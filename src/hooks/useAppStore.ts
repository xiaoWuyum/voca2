import { useCallback, useEffect, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import type {
  AIResponse,
  AppState,
  CollectionItem,
  CollectionType,
  CustomStyle,
  DialogueQuery,
  Scene,
  Tag,
  VocabularyQuery,
} from '@/types';

const STORAGE_KEY = 'english-learning-assistant-v2';

const defaultState: AppState = {
  scenes: [],
  tags: [],
  customStyles: [],
  dialogueQueries: [],
  collections: [],
  vocabularyQueries: [],
};

const initializeDefaultData = (): AppState => {
  const dailyScene: Scene = {
    id: uuidv4(),
    name: 'Daily English',
    description: 'Common conversations for everyday situations',
    createdAt: Date.now(),
  };

  const dailyTag: Tag = {
    id: uuidv4(),
    sceneId: dailyScene.id,
    name: 'Daily conversation',
    createdAt: Date.now(),
  };

  return {
    ...defaultState,
    scenes: [dailyScene],
    tags: [dailyTag],
  };
};

const loadInitialState = (): AppState => {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return initializeDefaultData();

  try {
    return JSON.parse(stored) as AppState;
  } catch {
    return initializeDefaultData();
  }
};

export function useAppStore() {
  const [state, setState] = useState<AppState>(defaultState);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    setState(loadInitialState());
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    if (isLoaded) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  }, [isLoaded, state]);

  const addScene = useCallback((name: string, description?: string) => {
    const newScene: Scene = {
      id: uuidv4(),
      name,
      description,
      createdAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      scenes: [...prev.scenes, newScene],
    }));
    return newScene.id;
  }, []);

  const updateScene = useCallback((id: string, updates: Partial<Scene>) => {
    setState((prev) => ({
      ...prev,
      scenes: prev.scenes.map((scene) =>
        scene.id === id ? { ...scene, ...updates } : scene
      ),
    }));
  }, []);

  const deleteScene = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      scenes: prev.scenes.filter((scene) => scene.id !== id),
      tags: prev.tags.filter((tag) => tag.sceneId !== id),
    }));
  }, []);

  const addTag = useCallback((sceneId: string, name: string) => {
    const newTag: Tag = {
      id: uuidv4(),
      sceneId,
      name,
      createdAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      tags: [...prev.tags, newTag],
    }));
    return newTag.id;
  }, []);

  const updateTag = useCallback((id: string, updates: Partial<Tag>) => {
    setState((prev) => ({
      ...prev,
      tags: prev.tags.map((tag) =>
        tag.id === id ? { ...tag, ...updates } : tag
      ),
    }));
  }, []);

  const deleteTag = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      tags: prev.tags.filter((tag) => tag.id !== id),
    }));
  }, []);

  const getTagsByScene = useCallback(
    (sceneId: string) => state.tags.filter((tag) => tag.sceneId === sceneId),
    [state.tags]
  );

  const addCustomStyle = useCallback((name: string, prompt: string) => {
    const newStyle: CustomStyle = {
      id: uuidv4(),
      name,
      prompt,
      createdAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      customStyles: [...prev.customStyles, newStyle],
    }));
    return newStyle.id;
  }, []);

  const updateCustomStyle = useCallback((id: string, updates: Partial<CustomStyle>) => {
    setState((prev) => ({
      ...prev,
      customStyles: prev.customStyles.map((style) =>
        style.id === id ? { ...style, ...updates } : style
      ),
    }));
  }, []);

  const deleteCustomStyle = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      customStyles: prev.customStyles.filter((style) => style.id !== id),
    }));
  }, []);

  const addDialogueQuery = useCallback(
    (sceneId: string, tagId: string, question: string, responses: AIResponse[]) => {
      const newQuery: DialogueQuery = {
        id: uuidv4(),
        sceneId,
        tagId,
        question,
        responses,
        createdAt: Date.now(),
      };
      setState((prev) => ({
        ...prev,
        dialogueQueries: [newQuery, ...prev.dialogueQueries],
      }));
      return newQuery.id;
    },
    []
  );

  const deleteDialogueQuery = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      dialogueQueries: prev.dialogueQueries.filter((q) => q.id !== id),
    }));
  }, []);

  const getQueriesByTag = useCallback(
    (tagId: string) => state.dialogueQueries.filter((q) => q.tagId === tagId),
    [state.dialogueQueries]
  );

  const addCollection = useCallback(
    (
      type: CollectionType,
      content: string,
      translation?: string,
      note?: string,
      context?: string,
      tags: string[] = []
    ) => {
      const newItem: CollectionItem = {
        id: uuidv4(),
        type,
        content,
        translation,
        note,
        context,
        tags,
        createdAt: Date.now(),
      };
      setState((prev) => ({
        ...prev,
        collections: [newItem, ...prev.collections],
      }));
      return newItem.id;
    },
    []
  );

  const updateCollection = useCallback((id: string, updates: Partial<CollectionItem>) => {
    setState((prev) => ({
      ...prev,
      collections: prev.collections.map((item) =>
        item.id === id ? { ...item, ...updates } : item
      ),
    }));
  }, []);

  const deleteCollection = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      collections: prev.collections.filter((item) => item.id !== id),
    }));
  }, []);

  const getCollectionsByType = useCallback(
    (type: CollectionType) => state.collections.filter((item) => item.type === type),
    [state.collections]
  );

  const addVocabularyQuery = useCallback(
    (
      word: string,
      englishDefinition: string,
      chineseDefinition: string,
      synonyms: string[],
      examples: string[]
    ) => {
      const newQuery: VocabularyQuery = {
        id: uuidv4(),
        word,
        englishDefinition,
        chineseDefinition,
        synonyms,
        examples,
        createdAt: Date.now(),
      };

      setState((prev) => {
        const existingIndex = prev.vocabularyQueries.findIndex(
          (v) => v.word.toLowerCase() === word.toLowerCase()
        );

        if (existingIndex < 0) {
          return {
            ...prev,
            vocabularyQueries: [newQuery, ...prev.vocabularyQueries],
          };
        }

        return {
          ...prev,
          vocabularyQueries: prev.vocabularyQueries.map((v, index) =>
            index === existingIndex ? newQuery : v
          ),
        };
      });
      return newQuery.id;
    },
    []
  );

  const deleteVocabularyQuery = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      vocabularyQueries: prev.vocabularyQueries.filter((v) => v.id !== id),
    }));
  }, []);

  const searchVocabulary = useCallback(
    (word: string) =>
      state.vocabularyQueries.find((v) => v.word.toLowerCase() === word.toLowerCase()),
    [state.vocabularyQueries]
  );

  return {
    state,
    isLoaded,
    addScene,
    updateScene,
    deleteScene,
    addTag,
    updateTag,
    deleteTag,
    getTagsByScene,
    addCustomStyle,
    updateCustomStyle,
    deleteCustomStyle,
    addDialogueQuery,
    deleteDialogueQuery,
    getQueriesByTag,
    addCollection,
    updateCollection,
    deleteCollection,
    getCollectionsByType,
    addVocabularyQuery,
    deleteVocabularyQuery,
    searchVocabulary,
  };
}
