import { createContext, useContext, useState, ReactNode, useCallback } from "react";

type View = "streams" | "documents" | "settings";

interface AppContextType {
  activeView: View;
  setActiveView: (view: View) => void;
  activeStreamId: string | null;
  setActiveStreamId: (id: string | null) => void;
  activeDocumentId: string | null;
  setActiveDocumentId: (id: string | null) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  agentPanelOpen: boolean;
  setAgentPanelOpen: (open: boolean) => void;
}

const AppContext = createContext<AppContextType>({
  activeView: "streams",
  setActiveView: () => {},
  activeStreamId: null,
  setActiveStreamId: () => {},
  activeDocumentId: null,
  setActiveDocumentId: () => {},
  sidebarOpen: true,
  setSidebarOpen: () => {},
  agentPanelOpen: true,
  setAgentPanelOpen: () => {},
});

export function useApp() {
  return useContext(AppContext);
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [activeView, setActiveView] = useState<View>("streams");
  const [activeStreamId, setActiveStreamId] = useState<string | null>(null);
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [agentPanelOpen, setAgentPanelOpen] = useState(true);

  const handleSetActiveView = useCallback((view: View) => {
    setActiveView(view);
  }, []);

  return (
    <AppContext.Provider
      value={{
        activeView,
        setActiveView: handleSetActiveView,
        activeStreamId,
        setActiveStreamId,
        activeDocumentId,
        setActiveDocumentId,
        sidebarOpen,
        setSidebarOpen,
        agentPanelOpen,
        setAgentPanelOpen,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
