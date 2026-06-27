package main

import (
	"bufio"
	"bytes"
	"crypto/rand"
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"hash"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"
)

const (
	opText   = 1
	opBinary = 2
	opClose  = 8
)

type clientMessage struct {
	Type     string `json:"type"`
	Language string `json:"language,omitempty"`
}

type serverMessage struct {
	Type    string `json:"type"`
	Text    string `json:"text,omitempty"`
	Message string `json:"message,omitempty"`
}

type asrSession interface {
	Start(language string) error
	AcceptAudio(chunk []byte) error
	Stop() (string, error)
	Results() <-chan serverMessage
}

type mockASRSession struct {
	bytes   int
	results chan serverMessage
}

func (s *mockASRSession) Start(language string) error {
	s.results = make(chan serverMessage, 4)
	return nil
}

func (s *mockASRSession) AcceptAudio(chunk []byte) error {
	s.bytes += len(chunk)
	return nil
}

func (s *mockASRSession) Stop() (string, error) {
	defer close(s.results)
	if s.bytes == 0 {
		return "", errors.New("no audio received")
	}
	if text := os.Getenv("ASR_MOCK_TEXT"); text != "" {
		return text, nil
	}
	examples := []string{
		"I need to reschedule our meeting for tomorrow afternoon.",
		"Could you help me explain this idea more naturally?",
		"I am preparing for a presentation about our new project.",
		"Let's review the key points before we send the message.",
	}
	return examples[int(time.Now().UnixNano())%len(examples)], nil
}

func (s *mockASRSession) Results() <-chan serverMessage {
	if s.results == nil {
		s.results = make(chan serverMessage)
	}
	return s.results
}

func newASRSession() asrSession {
	provider := strings.ToLower(os.Getenv("ASR_PROVIDER"))
	switch provider {
	case "", "mock":
		return &mockASRSession{}
	case "funasr":
		return newFunASRSession()
	case "whisper", "faster-whisper", "local-whisper":
		return newWhisperASRSession()
	case "volc":
		return newVolcASRSession()
	default:
		return &mockASRSession{}
	}
}

type whisperASRSession struct {
	language string
	audio    bytes.Buffer
	results  chan serverMessage
}

type whisperResponse struct {
	Text  string `json:"text"`
	Error string `json:"error,omitempty"`
}

func newWhisperASRSession() asrSession {
	return &whisperASRSession{
		results: make(chan serverMessage, 4),
	}
}

func (s *whisperASRSession) Start(language string) error {
	s.language = language
	s.audio.Reset()
	if s.results == nil {
		s.results = make(chan serverMessage, 4)
	}
	return nil
}

func (s *whisperASRSession) AcceptAudio(chunk []byte) error {
	_, err := s.audio.Write(chunk)
	return err
}

func (s *whisperASRSession) Stop() (string, error) {
	defer close(s.results)
	if s.audio.Len() == 0 {
		return "", errors.New("no audio received")
	}

	endpoint := envOrDefault("WHISPER_HTTP_URL", "http://127.0.0.1:8899/transcribe")
	req, err := http.NewRequest(http.MethodPost, endpoint, bytes.NewReader(s.audio.Bytes()))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "audio/webm")
	if s.language != "" {
		req.Header.Set("X-Language", s.language)
	}

	client := &http.Client{Timeout: 2 * time.Minute}
	resp, err := client.Do(req)
	if err != nil {
		return "", fmt.Errorf("call local Whisper service: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("Whisper service returned %s: %s", resp.Status, strings.TrimSpace(string(body)))
	}

	var parsed whisperResponse
	if err := json.Unmarshal(body, &parsed); err != nil {
		return "", fmt.Errorf("decode Whisper response: %w", err)
	}
	if parsed.Error != "" {
		return "", errors.New(parsed.Error)
	}
	return strings.TrimSpace(parsed.Text), nil
}

func (s *whisperASRSession) Results() <-chan serverMessage {
	if s.results == nil {
		s.results = make(chan serverMessage)
	}
	return s.results
}

func main() {
	addr := flag.String("addr", envOrDefault("ASR_ADDR", ":8787"), "listen address")
	flag.Parse()

	mux := http.NewServeMux()
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("ok"))
	})
	mux.HandleFunc("/ws/asr", handleASRWebSocket)

	server := &http.Server{
		Addr:              *addr,
		Handler:           withCORS(mux),
		ReadHeaderTimeout: 5 * time.Second,
	}

	log.Printf("ASR server listening on %s", *addr)
	if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}

func handleASRWebSocket(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrade(w, r)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	defer conn.Close()

	session := newASRSession()
	started := false
	done := make(chan struct{})
	defer close(done)

	go func() {
		for {
			select {
			case <-done:
				return
			case msg, ok := <-session.Results():
				if !ok {
					return
				}
				if err := conn.WriteJSON(msg); err != nil {
					return
				}
			}
		}
	}()

	for {
		opcode, payload, err := conn.ReadFrame()
		if err != nil {
			if !errors.Is(err, io.EOF) {
				log.Printf("read ws frame: %v", err)
			}
			return
		}

		switch opcode {
		case opText:
			var msg clientMessage
			if err := json.Unmarshal(payload, &msg); err != nil {
				_ = conn.WriteJSON(serverMessage{Type: "error", Message: "invalid json message"})
				continue
			}

			switch msg.Type {
			case "start":
				if err := session.Start(msg.Language); err != nil {
					_ = conn.WriteJSON(serverMessage{Type: "error", Message: err.Error()})
					continue
				}
				started = true
				_ = conn.WriteJSON(serverMessage{Type: "ready"})
			case "stop":
				text, err := session.Stop()
				if err != nil {
					_ = conn.WriteJSON(serverMessage{Type: "error", Message: err.Error()})
					return
				}
				if text != "" {
					_ = conn.WriteJSON(serverMessage{Type: "final", Text: text})
				}
				_ = conn.WriteClose()
				return
			default:
				_ = conn.WriteJSON(serverMessage{Type: "error", Message: "unknown message type"})
			}
		case opBinary:
			if !started {
				_ = conn.WriteJSON(serverMessage{Type: "error", Message: "send start before audio"})
				continue
			}
			if err := session.AcceptAudio(payload); err != nil {
				_ = conn.WriteJSON(serverMessage{Type: "error", Message: err.Error()})
				return
			}
		case opClose:
			return
		}
	}
}

type wsConn struct {
	c          net.Conn
	maskWrites bool
}

type bufferedConn struct {
	net.Conn
	reader *bufio.Reader
}

func (c *bufferedConn) Read(p []byte) (int, error) {
	return c.reader.Read(p)
}

func upgrade(w http.ResponseWriter, r *http.Request) (*wsConn, error) {
	if strings.ToLower(r.Header.Get("Upgrade")) != "websocket" {
		return nil, errors.New("missing websocket upgrade")
	}

	key := r.Header.Get("Sec-WebSocket-Key")
	if key == "" {
		return nil, errors.New("missing websocket key")
	}

	hj, ok := w.(http.Hijacker)
	if !ok {
		return nil, errors.New("websocket hijacking unsupported")
	}

	conn, buf, err := hj.Hijack()
	if err != nil {
		return nil, err
	}

	accept := websocketAccept(key)
	response := "HTTP/1.1 101 Switching Protocols\r\n" +
		"Upgrade: websocket\r\n" +
		"Connection: Upgrade\r\n" +
		"Sec-WebSocket-Accept: " + accept + "\r\n\r\n"

	if _, err := buf.WriteString(response); err != nil {
		_ = conn.Close()
		return nil, err
	}
	if err := buf.Flush(); err != nil {
		_ = conn.Close()
		return nil, err
	}

	return &wsConn{c: conn}, nil
}

func websocketAccept(key string) string {
	var h hash.Hash = sha1.New()
	_, _ = h.Write([]byte(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"))
	return base64.StdEncoding.EncodeToString(h.Sum(nil))
}

func (c *wsConn) Close() error {
	return c.c.Close()
}

func (c *wsConn) ReadFrame() (byte, []byte, error) {
	header := make([]byte, 2)
	if _, err := io.ReadFull(c.c, header); err != nil {
		return 0, nil, err
	}

	opcode := header[0] & 0x0f
	masked := header[1]&0x80 != 0
	length := uint64(header[1] & 0x7f)

	switch length {
	case 126:
		ext := make([]byte, 2)
		if _, err := io.ReadFull(c.c, ext); err != nil {
			return 0, nil, err
		}
		length = uint64(binary.BigEndian.Uint16(ext))
	case 127:
		ext := make([]byte, 8)
		if _, err := io.ReadFull(c.c, ext); err != nil {
			return 0, nil, err
		}
		length = binary.BigEndian.Uint64(ext)
	}

	var maskKey [4]byte
	if masked {
		if _, err := io.ReadFull(c.c, maskKey[:]); err != nil {
			return 0, nil, err
		}
	}

	payload := make([]byte, length)
	if _, err := io.ReadFull(c.c, payload); err != nil {
		return 0, nil, err
	}

	if masked {
		for i := range payload {
			payload[i] ^= maskKey[i%4]
		}
	}

	return opcode, payload, nil
}

func (c *wsConn) WriteJSON(v any) error {
	payload, err := json.Marshal(v)
	if err != nil {
		return err
	}
	return c.WriteFrame(opText, payload)
}

func (c *wsConn) WriteClose() error {
	return c.WriteFrame(opClose, []byte{})
}

func (c *wsConn) WriteFrame(opcode byte, payload []byte) error {
	header := []byte{0x80 | opcode}
	length := len(payload)
	maskBit := byte(0)
	if c.maskWrites {
		maskBit = 0x80
	}

	switch {
	case length < 126:
		header = append(header, maskBit|byte(length))
	case length <= 65535:
		header = append(header, maskBit|126, byte(length>>8), byte(length))
	default:
		header = append(header, maskBit|127)
		var ext [8]byte
		binary.BigEndian.PutUint64(ext[:], uint64(length))
		header = append(header, ext[:]...)
	}

	if c.maskWrites {
		var maskKey [4]byte
		if _, err := rand.Read(maskKey[:]); err != nil {
			return err
		}
		header = append(header, maskKey[:]...)
		masked := make([]byte, len(payload))
		for i := range payload {
			masked[i] = payload[i] ^ maskKey[i%4]
		}
		payload = masked
	}

	if _, err := c.c.Write(header); err != nil {
		return err
	}
	_, err := c.c.Write(payload)
	return err
}

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func envOrDefault(key string, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func newVolcASRSession() asrSession {
	return &mockASRSession{}
}

type funASRSession struct {
	url     string
	mode    string
	results chan serverMessage
	conn    *wsConn
	mu      sync.Mutex
}

func newFunASRSession() asrSession {
	return &funASRSession{
		url:     envOrDefault("FUNASR_WS_URL", "ws://127.0.0.1:10095"),
		mode:    envOrDefault("FUNASR_MODE", "2pass"),
		results: make(chan serverMessage, 16),
	}
}

func (s *funASRSession) Start(language string) error {
	conn, err := dialWebSocket(s.url)
	if err != nil {
		return fmt.Errorf("connect FunASR: %w", err)
	}
	s.conn = conn

	start := map[string]any{
		"mode":           s.mode,
		"wav_name":       "voca-browser",
		"wav_format":     envOrDefault("FUNASR_WAV_FORMAT", "webm"),
		"is_speaking":    true,
		"hotwords":       envOrDefault("FUNASR_HOTWORDS", ""),
		"itn":            envOrDefault("FUNASR_ITN", "true") != "false",
		"chunk_size":     []int{5, 10, 5},
		"chunk_interval": 10,
		"language":       language,
	}

	if value := os.Getenv("FUNASR_CHUNK_SIZE"); value != "" {
		start["chunk_size"] = value
	}

	if err := conn.WriteJSON(start); err != nil {
		_ = conn.Close()
		return fmt.Errorf("send FunASR start: %w", err)
	}

	go s.readLoop()
	return nil
}

func (s *funASRSession) AcceptAudio(chunk []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.conn == nil {
		return errors.New("FunASR connection not started")
	}
	return s.conn.WriteFrame(opBinary, chunk)
}

func (s *funASRSession) Stop() (string, error) {
	s.mu.Lock()
	conn := s.conn
	s.conn = nil
	s.mu.Unlock()

	if conn == nil {
		return "", errors.New("FunASR connection not started")
	}

	_ = conn.WriteJSON(map[string]any{"is_speaking": false})
	_ = conn.WriteClose()
	_ = conn.Close()

	return "", nil
}

func (s *funASRSession) Results() <-chan serverMessage {
	return s.results
}

func (s *funASRSession) readLoop() {
	defer close(s.results)
	for {
		opcode, payload, err := s.conn.ReadFrame()
		if err != nil {
			return
		}
		if opcode == opClose {
			return
		}
		if opcode != opText {
			continue
		}

		msg := parseFunASRMessage(payload)
		if msg.Type != "" {
			s.results <- msg
		}
	}
}

func parseFunASRMessage(payload []byte) serverMessage {
	var raw map[string]any
	if err := json.Unmarshal(payload, &raw); err != nil {
		return serverMessage{}
	}

	text, _ := raw["text"].(string)
	if text == "" {
		text, _ = raw["result"].(string)
	}
	if text == "" {
		return serverMessage{}
	}

	mode, _ := raw["mode"].(string)
	isFinal := false
	if value, ok := raw["is_final"].(bool); ok {
		isFinal = value
	}
	if value, ok := raw["sentence_end"].(bool); ok {
		isFinal = isFinal || value
	}
	if strings.Contains(strings.ToLower(mode), "offline") || strings.Contains(strings.ToLower(mode), "2pass-offline") {
		isFinal = true
	}

	if isFinal {
		return serverMessage{Type: "final", Text: text}
	}
	return serverMessage{Type: "partial", Text: text}
}

func dialWebSocket(rawURL string) (*wsConn, error) {
	u, err := url.Parse(rawURL)
	if err != nil {
		return nil, err
	}

	host := u.Host
	if !strings.Contains(host, ":") {
		if u.Scheme == "wss" {
			host += ":443"
		} else {
			host += ":80"
		}
	}
	if u.Scheme == "wss" {
		return nil, errors.New("wss FunASR URL is not supported by the no-dependency client yet")
	}

	conn, err := net.DialTimeout("tcp", host, 5*time.Second)
	if err != nil {
		return nil, err
	}

	path := u.RequestURI()
	if path == "" {
		path = "/"
	}

	keyBytes := make([]byte, 16)
	if _, err := rand.Read(keyBytes); err != nil {
		_ = conn.Close()
		return nil, err
	}
	key := base64.StdEncoding.EncodeToString(keyBytes)

	req := "GET " + path + " HTTP/1.1\r\n" +
		"Host: " + u.Host + "\r\n" +
		"Upgrade: websocket\r\n" +
		"Connection: Upgrade\r\n" +
		"Sec-WebSocket-Version: 13\r\n" +
		"Sec-WebSocket-Key: " + key + "\r\n\r\n"

	if _, err := conn.Write([]byte(req)); err != nil {
		_ = conn.Close()
		return nil, err
	}

	reader := bufio.NewReader(conn)
	status, err := reader.ReadString('\n')
	if err != nil {
		_ = conn.Close()
		return nil, err
	}
	if !strings.Contains(status, "101") {
		_ = conn.Close()
		return nil, fmt.Errorf("unexpected websocket status: %s", strings.TrimSpace(status))
	}
	for {
		line, err := reader.ReadString('\n')
		if err != nil {
			_ = conn.Close()
			return nil, err
		}
		if line == "\r\n" {
			break
		}
	}

	return &wsConn{c: &bufferedConn{Conn: conn, reader: reader}, maskWrites: true}, nil
}

func requireEnv(keys ...string) error {
	missing := make([]string, 0)
	for _, key := range keys {
		if os.Getenv(key) == "" {
			missing = append(missing, key)
		}
	}
	if len(missing) > 0 {
		return fmt.Errorf("missing env: %s", strings.Join(missing, ", "))
	}
	return nil
}
