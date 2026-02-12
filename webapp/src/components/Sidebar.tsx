import { useState } from "react";
import { useApp } from "@/lib/app-context";
import { useTeam } from "@/lib/team-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { signOut } from "@/lib/auth-client";
import { useNavigate } from "react-router-dom";
import {
  Radio,
  FolderOpen,
  FileText,
  Plus,
  Settings,
  LogOut,
  ChevronDown,
  Trash2,
} from "lucide-react";
import { CreateStreamDialog } from "./CreateStreamDialog";

interface Stream {
  id: string;
  name: string;
  description: string | null;
  rule: string | null;
  isFolder: boolean;
  isActive: boolean;
  _count: { tweets: number; folderTweets: number };
}

export function Sidebar() {
  const { activeView, setActiveView, activeStreamId, setActiveStreamId } = useApp();
  const { activeTeam, teams, setActiveTeam } = useTeam();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [showTeamMenu, setShowTeamMenu] = useState(false);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);

  const { data: streams = [] } = useQuery<Stream[]>({
    queryKey: ["streams", activeTeam?.id],
    queryFn: () => api.get<Stream[]>(`/api/streams?teamId=${activeTeam?.id}`),
    enabled: !!activeTeam?.id,
  });

  const realStreams = streams.filter((s) => !s.isFolder && s.name !== "__imported__");
  const folders = streams.filter((s) => s.isFolder);

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  const handleFolderDrop = async (e: React.DragEvent, folderId: string) => {
    e.preventDefault();
    setDragOverFolderId(null);
    const tweetId = e.dataTransfer.getData("text/plain");
    if (!tweetId) return;
    try {
      await api.post("/api/folders/add-tweet", { tweetId, folderId });
      queryClient.invalidateQueries({ queryKey: ["tweets", folderId] });
      queryClient.invalidateQueries({ queryKey: ["streams"] });
    } catch (err) {
      console.error("Failed to add tweet to folder:", err);
    }
  };

  const handleDeleteFolder = async (e: React.MouseEvent, folderId: string) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this folder?")) return;
    try {
      await api.delete(`/api/streams/${folderId}`);
      if (activeStreamId === folderId) {
        setActiveStreamId(null);
      }
      queryClient.invalidateQueries({ queryKey: ["streams"] });
    } catch (err) {
      console.error("Failed to delete folder:", err);
    }
  };

  return (
    <>
      <div className="w-64 h-screen flex flex-col bg-sidebar border-r border-sidebar-border shrink-0">
        {/* Team selector */}
        <div className="p-3">
          <button
            onClick={() => setShowTeamMenu(!showTeamMenu)}
            className="w-full flex items-center justify-between px-2 py-1.5 rounded-md hover:bg-sidebar-accent transition-colors text-sm"
          >
            <span className="font-medium truncate">{activeTeam?.name || "Select team"}</span>
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          </button>

          {showTeamMenu && (
            <div className="mt-1 bg-popover rounded-md border border-border shadow-lg overflow-hidden">
              {teams.map((team) => (
                <button
                  key={team.id}
                  onClick={() => {
                    setActiveTeam(team);
                    setShowTeamMenu(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-sm hover:bg-accent transition-colors ${
                    team.id === activeTeam?.id ? "bg-accent" : ""
                  }`}
                >
                  {team.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Nav items */}
        <div className="flex-1 overflow-y-auto no-scrollbar py-2">
          {/* Streams section */}
          <div className="px-3 mb-1">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                Streams
              </span>
              <button
                onClick={() => setShowCreate(true)}
                className="p-0.5 rounded hover:bg-sidebar-accent transition-colors text-muted-foreground hover:text-foreground"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {realStreams.map((stream) => (
              <button
                key={stream.id}
                onClick={() => {
                  setActiveView("streams");
                  setActiveStreamId(stream.id);
                }}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors ${
                  activeView === "streams" && activeStreamId === stream.id
                    ? "bg-sidebar-accent text-sidebar-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
                }`}
              >
                <Radio className={`w-3.5 h-3.5 shrink-0 ${stream.isActive ? "text-emerald-400" : ""}`} />
                <span className="truncate">{stream.name}</span>
                <span className="ml-auto text-[11px] text-muted-foreground">
                  {stream._count.tweets}
                </span>
              </button>
            ))}
          </div>

          {/* Folders section */}
          <div className="px-3 mb-1 mt-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                Folders
              </span>
              <button
                onClick={() => setShowCreate(true)}
                className="p-0.5 rounded hover:bg-sidebar-accent transition-colors text-muted-foreground hover:text-foreground"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {folders.map((folder) => (
              <div
                key={folder.id}
                className="group relative"
              >
                <button
                  onClick={() => {
                    setActiveView("streams");
                    setActiveStreamId(folder.id);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverFolderId(folder.id);
                  }}
                  onDragLeave={() => setDragOverFolderId(null)}
                  onDrop={(e) => handleFolderDrop(e, folder.id)}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-all ${
                    dragOverFolderId === folder.id
                      ? "bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40"
                      : activeView === "streams" && activeStreamId === folder.id
                        ? "bg-sidebar-accent text-sidebar-foreground"
                        : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
                  }`}
                >
                  <FolderOpen className={`w-3.5 h-3.5 shrink-0 ${dragOverFolderId === folder.id ? "text-emerald-400" : ""}`} />
                  <span className="truncate">{folder.name}</span>
                  <span className="ml-auto text-[11px] text-muted-foreground group-hover:hidden">
                    {folder._count.folderTweets}
                  </span>
                </button>
                <button
                  onClick={(e) => handleDeleteFolder(e, folder.id)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-destructive/20 transition-all text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          <div className="px-3 mt-3">
            <button
              onClick={() => setActiveView("documents")}
              className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors ${
                activeView === "documents"
                  ? "bg-sidebar-accent text-sidebar-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Documents</span>
            </button>
          </div>
        </div>

        {/* Bottom actions */}
        <div className="p-3 space-y-1">
          <button
            onClick={() => setActiveView("settings")}
            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors ${
              activeView === "settings"
                ? "bg-sidebar-accent text-sidebar-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Settings</span>
          </button>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      <CreateStreamDialog open={showCreate} onClose={() => setShowCreate(false)} />
    </>
  );
}
