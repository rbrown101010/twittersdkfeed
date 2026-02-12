import { useState, useRef, useEffect } from "react";
import { Heart, Repeat2, MessageCircle, Quote, ExternalLink, X, Plus, Tag as TagIcon } from "lucide-react";
import { api } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { useTeam } from "@/lib/team-context";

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

interface TweetCardProps {
  tweet: Tweet;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent, tweetId: string) => void;
  onDrag?: (e: React.DragEvent) => void;
  onDragEnd?: () => void;
  onRemove?: (tweetId: string) => void;
  allTags?: Tag[];
}

function formatCount(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(1) + "K";
  return String(n);
}

function timeAgo(date: string): string {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return "now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const TAG_COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6",
  "#3b82f6", "#8b5cf6", "#ec4899", "#6b7280",
];

export function TweetCard({ tweet, draggable, onDragStart, onDrag, onDragEnd, onRemove, allTags = [] }: TweetCardProps) {
  const { activeTeam } = useTeam();
  const queryClient = useQueryClient();
  const [showTagMenu, setShowTagMenu] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showTagMenu && inputRef.current) {
      inputRef.current.focus();
    }
  }, [showTagMenu]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowTagMenu(false);
      }
    }
    if (showTagMenu) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [showTagMenu]);

  const handleAddTag = async (tagId: string) => {
    await api.post("/api/tags/add-to-tweet", { tweetId: tweet.id, tagId });
    queryClient.invalidateQueries({ queryKey: ["tweets"] });
    setShowTagMenu(false);
  };

  const handleRemoveTag = async (tagId: string) => {
    await api.post("/api/tags/remove-from-tweet", { tweetId: tweet.id, tagId });
    queryClient.invalidateQueries({ queryKey: ["tweets"] });
  };

  const handleCreateAndAddTag = async () => {
    if (!newTagName.trim() || !activeTeam) return;
    const color = TAG_COLORS[Math.floor(Math.random() * TAG_COLORS.length)];
    await api.post("/api/tags/add-by-name", {
      tweetId: tweet.id,
      tagName: newTagName.trim(),
      teamId: activeTeam.id,
      color,
    });
    queryClient.invalidateQueries({ queryKey: ["tweets"] });
    queryClient.invalidateQueries({ queryKey: ["tags"] });
    setNewTagName("");
    setShowTagMenu(false);
  };

  const tweetTags = tweet.tags || [];
  const availableTags = allTags.filter((t) => !tweetTags.some((tt) => tt.id === t.id));

  return (
    <div
      draggable={draggable}
      onDragStart={(e) => onDragStart?.(e, tweet.id)}
      onDrag={onDrag}
      onDragEnd={onDragEnd}
      className={`group relative p-4 bg-card rounded-lg border border-border hover:border-muted-foreground/20 transition-colors ${
        draggable ? "cursor-grab active:cursor-grabbing" : ""
      }`}
    >
      {/* Remove button - only shows on hover when onRemove is provided */}
      {onRemove && (
        <button
          onClick={() => onRemove(tweet.id)}
          className="absolute top-2 right-2 p-1 rounded-md bg-background/80 opacity-0 group-hover:opacity-100 hover:bg-destructive/20 hover:text-destructive transition-all"
          title="Remove from folder"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      {/* Author row */}
      <div className="flex items-center gap-2 mb-2">
        {tweet.authorAvatar ? (
          <img
            src={tweet.authorAvatar}
            alt=""
            className="w-8 h-8 rounded-full bg-secondary"
          />
        ) : (
          <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-xs text-muted-foreground">
            {tweet.authorName[0]}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-medium truncate">{tweet.authorName}</span>
            <span className="text-xs text-muted-foreground truncate">@{tweet.authorHandle}</span>
          </div>
          <span className="text-[11px] text-muted-foreground">
            {formatCount(tweet.authorFollowers)} followers
          </span>
        </div>
        <span className="text-[11px] text-muted-foreground shrink-0">{timeAgo(tweet.tweetedAt)}</span>
      </div>

      {/* Tweet text */}
      <p className="text-sm text-foreground/90 leading-relaxed mb-3 whitespace-pre-wrap">{tweet.text}</p>

      {/* Tags */}
      <div className="flex items-center gap-1.5 flex-wrap mb-3">
        {tweetTags.map((tag) => (
          <span
            key={tag.id}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium"
            style={{ backgroundColor: tag.color + "20", color: tag.color }}
          >
            {tag.name}
            <button
              onClick={() => handleRemoveTag(tag.id)}
              className="hover:opacity-70 transition-opacity"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </span>
        ))}

        {/* Add tag button */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setShowTagMenu(!showTagMenu)}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors opacity-0 group-hover:opacity-100"
          >
            <Plus className="w-3 h-3" />
            <TagIcon className="w-3 h-3" />
          </button>

          {showTagMenu && (
            <div className="absolute bottom-full mb-1 left-0 w-48 bg-popover border border-border rounded-lg shadow-lg overflow-hidden z-20">
              <div className="p-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleCreateAndAddTag();
                    }
                    if (e.key === "Escape") {
                      setShowTagMenu(false);
                    }
                  }}
                  placeholder="New tag name..."
                  className="w-full px-2 py-1 text-xs bg-secondary rounded border-none outline-none placeholder:text-muted-foreground"
                />
              </div>
              {availableTags.length > 0 && (
                <div className="max-h-32 overflow-y-auto">
                  {availableTags.map((tag) => (
                    <button
                      key={tag.id}
                      onClick={() => handleAddTag(tag.id)}
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-accent transition-colors text-left"
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: tag.color }}
                      />
                      {tag.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Metrics */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1 text-muted-foreground">
          <Heart className="w-3.5 h-3.5" />
          <span className="text-xs">{formatCount(tweet.likeCount)}</span>
        </div>
        <div className="flex items-center gap-1 text-muted-foreground">
          <Repeat2 className="w-3.5 h-3.5" />
          <span className="text-xs">{formatCount(tweet.retweetCount)}</span>
        </div>
        <div className="flex items-center gap-1 text-muted-foreground">
          <MessageCircle className="w-3.5 h-3.5" />
          <span className="text-xs">{formatCount(tweet.replyCount)}</span>
        </div>
        <div className="flex items-center gap-1 text-muted-foreground">
          <Quote className="w-3.5 h-3.5" />
          <span className="text-xs">{formatCount(tweet.quoteCount)}</span>
        </div>
        <a
          href={tweet.permalink}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto text-muted-foreground hover:text-foreground transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}
