import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { useApp } from "@/lib/app-context";
import { useTeam } from "@/lib/team-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { TweetCard } from "./TweetCard";
import { Trash2, Power, PowerOff, Link, RefreshCw } from "lucide-react";

interface Stream {
  id: string;
  name: string;
  description: string | null;
  rule: string | null;
  ruleId: string | null;
  isFolder: boolean;
  isActive: boolean;
}

interface Tag {
  id: string;
  name: string;
  color: string;
}

interface Tweet {
  id: string;
  tweetId: string;
  text: string;
  authorHandle: string;
  authorName: string;
  authorFollowers: number;
  authorAvatar: string | null;
  likeCount: number;
  retweetCount: number;
  replyCount: number;
  quoteCount: number;
  permalink: string;
  tweetedAt: string;
  streamId: string;
  tags?: Tag[];
}

export function StreamView() {
  const { activeStreamId, setActiveStreamId, setActiveView } = useApp();
  const { activeTeam } = useTeam();
  const queryClient = useQueryClient();
  const [pasteUrl, setPasteUrl] = useState("");
  const [pasting, setPasting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [draggingTweet, setDraggingTweet] = useState<Tweet | null>(null);
  const [dragPos, setDragPos] = useState({ x: 0, y: 0 });
  const [overSidebar, setOverSidebar] = useState(false);
  const emptyImgRef = useRef<HTMLImageElement | null>(null);

  // Create transparent 1x1 image for hiding default drag ghost
  useEffect(() => {
    const img = new Image();
    img.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    emptyImgRef.current = img;
  }, []);

  const { data: streams = [] } = useQuery<Stream[]>({
    queryKey: ["streams", activeTeam?.id],
    queryFn: () => api.get<Stream[]>(`/api/streams?teamId=${activeTeam?.id}`),
    enabled: !!activeTeam?.id,
  });

  const stream = streams.find((s) => s.id === activeStreamId);

  const { data: tweets = [], isLoading } = useQuery<Tweet[]>({
    queryKey: ["tweets", activeStreamId],
    queryFn: () => api.get<Tweet[]>(`/api/tweets?streamId=${activeStreamId}`),
    enabled: !!activeStreamId,
    refetchInterval: 5000,
  });

  const { data: allTags = [] } = useQuery<Tag[]>({
    queryKey: ["tags", activeTeam?.id],
    queryFn: () => api.get<Tag[]>(`/api/tags?teamId=${activeTeam?.id}`),
    enabled: !!activeTeam?.id,
  });

  const handleToggleActive = async () => {
    if (!stream) return;
    if (stream.ruleId) {
      await api.post("/api/x-stream/rules/delete", { streamId: stream.id });
    } else if (stream.rule) {
      await api.post("/api/x-stream/rules/add", { streamId: stream.id });
    }
    queryClient.invalidateQueries({ queryKey: ["streams"] });
  };

  const handleDelete = async () => {
    if (!stream) return;
    if (stream.ruleId) {
      await api.post("/api/x-stream/rules/delete", { streamId: stream.id });
    }
    await api.delete(`/api/streams/${stream.id}`);
    queryClient.invalidateQueries({ queryKey: ["streams"] });
    setActiveStreamId(null);
  };

  const handlePasteUrl = async () => {
    if (!pasteUrl.trim() || !activeStreamId) return;
    setPasting(true);
    try {
      await api.post("/api/folders/paste-url", {
        url: pasteUrl.trim(),
        folderId: activeStreamId,
      });
      queryClient.invalidateQueries({ queryKey: ["tweets", activeStreamId] });
      setPasteUrl("");
    } catch (e) {
      console.error("Failed to paste URL:", e);
    } finally {
      setPasting(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (!stream?.isFolder) return;
    const tweetId = e.dataTransfer.getData("text/plain");
    if (!tweetId) return;
    try {
      await api.post("/api/folders/add-tweet", { tweetId, folderId: stream.id });
      queryClient.invalidateQueries({ queryKey: ["tweets", stream.id] });
    } catch (e) {
      console.error("Failed to add tweet:", e);
    }
  };

  const handleDragStart = (e: React.DragEvent, tweetId: string) => {
    e.dataTransfer.setData("text/plain", tweetId);
    // Hide default drag ghost
    if (emptyImgRef.current) {
      e.dataTransfer.setDragImage(emptyImgRef.current, 0, 0);
    }
    const tweet = tweets.find((t) => t.id === tweetId);
    if (tweet) setDraggingTweet(tweet);
    setDragPos({ x: e.clientX, y: e.clientY });
  };

  const handleDrag = useCallback((e: React.DragEvent) => {
    // clientX/clientY are 0 at the end of drag (dragend fires with 0,0)
    if (e.clientX === 0 && e.clientY === 0) return;
    setDragPos({ x: e.clientX, y: e.clientY });
    // Sidebar is 256px wide (w-64)
    setOverSidebar(e.clientX < 256);
  }, []);

  const handleDragEnd = useCallback(() => {
    setDraggingTweet(null);
    setOverSidebar(false);
  }, []);

  const handleRemoveFromFolder = async (tweetId: string) => {
    if (!stream?.isFolder) return;
    try {
      await api.post("/api/folders/remove-tweet", { tweetId, folderId: stream.id });
      queryClient.invalidateQueries({ queryKey: ["tweets", stream.id] });
      queryClient.invalidateQueries({ queryKey: ["streams"] });
    } catch (e) {
      console.error("Failed to remove tweet:", e);
    }
  };

  if (!activeStreamId || !stream) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
        Select a stream or folder from the sidebar
      </div>
    );
  }

  return (
    <div
      className={`flex-1 flex flex-col min-h-0 ${dragOver ? "ring-2 ring-inset ring-muted-foreground/30 rounded-lg" : ""}`}
      onDragOver={(e) => {
        if (stream.isFolder) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      {/* Header */}
      <div className="px-6 py-4 flex items-center gap-3 shrink-0">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-medium truncate">{stream.name}</h2>
          {stream.description && (
            <p className="text-xs text-muted-foreground truncate">{stream.description}</p>
          )}
        </div>

        <div className="flex items-center gap-1">
          {!stream.isFolder && stream.rule && (
            <button
              onClick={handleToggleActive}
              className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"
              title={stream.ruleId ? "Deactivate" : "Activate"}
            >
              {stream.ruleId ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}
            </button>
          )}
          <button
            onClick={() => queryClient.invalidateQueries({ queryKey: ["tweets", activeStreamId] })}
            className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={handleDelete}
            className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Rule display */}
      {!stream.isFolder && stream.rule && (
        <div className="px-6 py-2">
          <code className="text-xs text-muted-foreground font-mono">{stream.rule}</code>
        </div>
      )}

      {/* Paste URL for folders */}
      {stream.isFolder && (
        <div className="px-6 py-3 flex gap-2">
          <div className="flex items-center gap-2 flex-1 bg-secondary rounded-lg px-3">
            <Link className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <input
              type="text"
              value={pasteUrl}
              onChange={(e) => setPasteUrl(e.target.value)}
              placeholder="Paste a tweet URL to add it..."
              className="flex-1 py-2 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
              onKeyDown={(e) => e.key === "Enter" && handlePasteUrl()}
            />
          </div>
          <button
            onClick={handlePasteUrl}
            disabled={pasting || !pasteUrl.trim()}
            className="px-3 py-2 bg-foreground text-background rounded-lg text-sm font-medium disabled:opacity-40 hover:opacity-90 transition-opacity shrink-0"
          >
            {pasting ? "Adding..." : "Add"}
          </button>
        </div>
      )}

      {/* Tweets list */}
      <div className="flex-1 overflow-y-auto p-6">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-foreground" />
          </div>
        ) : tweets.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground text-sm">
            <p>No tweets yet</p>
            {!stream.isFolder && (
              <p className="text-xs mt-1">
                {stream.rule ? "Tweets will appear as they match your rule" : "Add a rule to start capturing tweets"}
              </p>
            )}
            {stream.isFolder && (
              <p className="text-xs mt-1">Drag tweets here or paste a tweet URL above</p>
            )}
          </div>
        ) : (
          <div className="space-y-3 max-w-2xl">
            {tweets.map((tweet) => (
              <TweetCard
                key={tweet.id}
                tweet={tweet}
                draggable
                onDragStart={handleDragStart}
                onDrag={handleDrag}
                onDragEnd={handleDragEnd}
                onRemove={stream.isFolder ? handleRemoveFromFolder : undefined}
                allTags={allTags}
              />
            ))}
          </div>
        )}
      </div>

      {/* Custom drag ghost */}
      {draggingTweet && createPortal(
        <div
          className="fixed pointer-events-none z-50"
          style={{
            left: dragPos.x - 120,
            top: dragPos.y - 24,
            transition: "opacity 150ms ease, transform 150ms ease",
            opacity: overSidebar ? 0.25 : 0.7,
            transform: overSidebar ? "scale(0.55)" : "scale(0.75)",
            transformOrigin: "top left",
            width: 320,
          }}
        >
          <div className="bg-card rounded-lg border border-border p-3 shadow-xl">
            <div className="flex items-center gap-2 mb-1.5">
              {draggingTweet.authorAvatar ? (
                <img src={draggingTweet.authorAvatar} alt="" className="w-6 h-6 rounded-full" />
              ) : (
                <div className="w-6 h-6 rounded-full bg-secondary flex items-center justify-center text-[10px] text-muted-foreground">
                  {draggingTweet.authorName[0]}
                </div>
              )}
              <span className="text-xs font-medium truncate">{draggingTweet.authorName}</span>
              <span className="text-[10px] text-muted-foreground">@{draggingTweet.authorHandle}</span>
            </div>
            <p className="text-xs text-foreground/80 leading-relaxed line-clamp-2">{draggingTweet.text}</p>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
