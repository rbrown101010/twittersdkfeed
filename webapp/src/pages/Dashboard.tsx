import { useTeam } from "@/lib/team-context";
import { useApp, AppProvider } from "@/lib/app-context";
import { Sidebar } from "@/components/Sidebar";
import { StreamView } from "@/components/StreamView";
import { AgentPanel } from "@/components/AgentPanel";
import { DocumentsView } from "@/components/DocumentsView";
import { SettingsView } from "@/components/SettingsView";
import { BotMessageSquare } from "lucide-react";

function DashboardContent() {
  const { activeTeam } = useTeam();
  const { activeView, agentPanelOpen, setAgentPanelOpen } = useApp();

  if (!activeTeam) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-foreground" />
      </div>
    );
  }

  return (
    <div className="h-screen flex bg-background overflow-hidden">
      <Sidebar />
      <main className="flex-1 flex flex-col min-h-0 min-w-0 relative">
        {activeView === "streams" && <StreamView />}
        {activeView === "documents" && <DocumentsView />}
        {activeView === "settings" && <SettingsView />}
      </main>

      {/* Agent panel with slide animation */}
      <div
        className="shrink-0 h-screen transition-[width] duration-300 ease-in-out overflow-hidden"
        style={{ width: agentPanelOpen ? 400 : 0 }}
      >
        <div className="w-[400px] h-full">
          <AgentPanel />
        </div>
      </div>

      {/* Agent tab on right edge when closed */}
      {!agentPanelOpen && (
        <button
          onClick={() => setAgentPanelOpen(true)}
          className="fixed right-0 top-1/2 -translate-y-1/2 z-20 flex items-center gap-1.5 bg-secondary/80 backdrop-blur-sm hover:bg-secondary text-muted-foreground hover:text-foreground px-1.5 py-3 rounded-l-lg transition-all duration-200 hover:px-2.5 border border-r-0 border-border/50"
          title="Open Agent"
        >
          <BotMessageSquare className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export default function Dashboard() {
  return (
    <AppProvider>
      <DashboardContent />
    </AppProvider>
  );
}
