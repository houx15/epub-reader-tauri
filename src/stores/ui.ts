import { create } from "zustand";

interface UiState {
  chromeVisible: boolean;
  setChromeVisible: (v: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  chromeVisible: true,
  setChromeVisible: (v) => set({ chromeVisible: v }),
}));
