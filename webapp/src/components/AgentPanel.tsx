import { useState, useRef, useEffect, useCallback } from "react";
import { useTeam } from "@/lib/team-context";
import { useApp } from "@/lib/app-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Send, SquarePen, FileText, AtSign, Radio, PanelRightClose } from "lucide-react";
import ReactMarkdown from "react-markdown";

const API_BASE_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:3000";

interface ChatMsg {
  id: string;
  role: string;
  content: string;
  createdAt: string;
  user?: { name: string; email: string } | null;
}

interface Stream {
  id: string;
  name: string;
  isFolder: boolean;
}

export function AgentPanel() {
  const { activeTeam } = useTeam();
  const { setAgentPanelOpen } = useApp();
  const queryClient = useQueryClient();
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [optimisticUserMsg, setOptimisticUserMsg] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [showMentions, setShowMentions] = useState(false);
  const [mentionFilter, setMentionFilter] = useState("");
  const [selectedMentions, setSelectedMentions] = useState<string[]>([]);
  const [mentionIndex, setMentionIndex] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const { data: history = [] } = useQuery<ChatMsg[]>({
    queryKey: ["chat-history", activeTeam?.id],
    queryFn: () => api.get<ChatMsg[]>(`/api/chat/history?teamId=${activeTeam?.id}`),
    enabled: !!activeTeam?.id,
  });

  const { data: streams = [] } = useQuery<Stream[]>({
    queryKey: ["streams", activeTeam?.id],
    queryFn: () => api.get<Stream[]>(`/api/streams?teamId=${activeTeam?.id}`),
    enabled: !!activeTeam?.id,
  });

  const visibleStreams = streams.filter((s) => s.name !== "__imported__");

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history, streamingText, optimisticUserMsg]);

  // Auto-resize textarea
  const autoResize = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    const maxHeight = 120; // ~5 lines
    el.style.height = Math.min(el.scrollHeight, maxHeight) + "px";
  }, []);

  useEffect(() => {
    autoResize();
  }, [input, autoResize]);

  const handleInputChange = (value: string) => {
    setInput(value);
    const lastAt = value.lastIndexOf("@");
    if (lastAt !== -1) {
      const afterAt = value.slice(lastAt + 1);
      const hasSpace = afterAt.includes(" ");
      if (!hasSpace) {
        setMentionFilter(afterAt.toLowerCase());
        setShowMentions(true);
        setMentionIndex(0);
        return;
      }
    }
    setShowMentions(false);
  };

  const insertMention = (stream: Stream) => {
    const lastAt = input.lastIndexOf("@");
    const before = input.slice(0, lastAt);
    const newInput = before + "@" + stream.name + " ";
    setInput(newInput);
    setShowMentions(false);
    if (!selectedMentions.includes(stream.id)) {
      setSelectedMentions([...selectedMentions, stream.id]);
    }
    inputRef.current?.focus();
  };

  const handleSend = async () => {
    if (!input.trim() || !activeTeam || streaming) return;

    const message = input.trim();
    setInput("");
    setStreaming(true);
    setStreamingText("");
    setShowMentions(false);
    setOptimisticUserMsg(message);

    // Reset textarea height
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
    }

    const mentionedIds: string[] = [...selectedMentions];
    const mentionRegex = /@(\S+)/g;
    let match;
    while ((match = mentionRegex.exec(message)) !== null) {
      const name = match[1];
      const found = streams.find(
        (s) => s.name.toLowerCase() === name.toLowerCase()
      );
      if (found && !mentionedIds.includes(found.id)) {
        mentionedIds.push(found.id);
      }
    }

    try {
      abortRef.current = new AbortController();

      const response = await fetch(`${API_BASE_URL}/api/chat/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          message,
          teamId: activeTeam.id,
          mentionedStreams: mentionedIds.length > 0 ? mentionedIds : undefined,
          sessionId: sessionId || undefined,
        }),
        signal: abortRef.current.signal,
      });

      if (!response.ok) throw new Error("Chat request failed");

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let buffer = "";
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data:")) {
            try {
              const data = JSON.parse(line.slice(5).trim());
              if (data.text) {
                fullText += data.text;
                setStreamingText(fullText);
              }
              if (data.streamCreated) {
                queryClient.invalidateQueries({ queryKey: ["streams"] });
              }
              if (data.tagsAdded) {
                queryClient.invalidateQueries({ queryKey: ["tweets"] });
                queryClient.invalidateQueries({ queryKey: ["tags"] });
              }
              if (data.done) {
                if (data.sessionId) setSessionId(data.sessionId);
              }
            } catch {
              // ignore parse errors
            }
          }
        }
      }
    } catch (e: unknown) {
      if (e instanceof Error && e.name !== "AbortError") {
        console.error("Chat error:", e);
      }
    } finally {
      setStreaming(false);
      setStreamingText("");
      setOptimisticUserMsg(null);
      setSelectedMentions([]);
      queryClient.invalidateQueries({ queryKey: ["chat-history"] });
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      queryClient.invalidateQueries({ queryKey: ["streams"] });
    }
  };

  const handleClear = async () => {
    if (!activeTeam) return;
    await api.delete(`/api/chat/history?teamId=${activeTeam.id}`);
    setSessionId(null);
    setOptimisticUserMsg(null);
    setStreamingText("");
    queryClient.invalidateQueries({ queryKey: ["chat-history"] });
  };

  const filteredStreams = visibleStreams.filter(
    (s) => s.name.toLowerCase().includes(mentionFilter)
  );

  const cleanContent = (text: string) => {
    return text
      .replace(/---DOCUMENT_START---[\s\S]*?---DOCUMENT_END---/g, "")
      .replace(/---STREAM_CREATE---[\s\S]*?---STREAM_END---/g, "")
      .trim();
  };

  const renderMarkdown = (text: string) => (
    <div className="agent-prose">
      <ReactMarkdown
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );

  return (
    <div className="w-[400px] h-screen flex flex-col border-l border-border shrink-0 bg-background">
      {/* Header */}
      <div className="px-4 py-3 flex items-center justify-between shrink-0">
        <h2 className="text-sm font-medium tracking-tight">Agent</h2>
        <div className="flex items-center gap-0.5">
          <button
            onClick={handleClear}
            className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"
            title="New chat"
          >
            <SquarePen className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setAgentPanelOpen(false)}
            className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"
            title="Close agent"
          >
            <PanelRightClose className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 no-scrollbar">
        <div className="space-y-4">
          {history.length === 0 && !streaming && !optimisticUserMsg && (
            <div className="text-center text-muted-foreground text-xs py-12">
              <p className="text-foreground/50">Ask about tweets, create streams, or generate reports.</p>
              <p className="mt-2 text-foreground/30 text-[11px]">
                Use @ to mention a stream
              </p>
            </div>
          )}

          {history.map((msg) => (
            <div key={msg.id}>
              {msg.role === "user" ? (
                <div className="flex justify-end">
                  <div className="bg-secondary rounded-2xl rounded-br-sm px-3.5 py-2 max-w-[85%]">
                    <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  </div>
                </div>
              ) : (
                <div>
                  {renderMarkdown(cleanContent(msg.content))}
                  {msg.content.includes("---DOCUMENT_START---") && (
                    <div className="flex items-center gap-1.5 mt-2 text-[11px] text-muted-foreground bg-secondary/50 rounded-md px-2.5 py-1.5 w-fit">
                      <FileText className="w-3 h-3" />
                      Document saved
                    </div>
                  )}
                  {msg.content.includes("---STREAM_CREATE---") && (
                    <div className="flex items-center gap-1.5 mt-2 text-[11px] text-emerald-400 bg-emerald-400/10 rounded-md px-2.5 py-1.5 w-fit">
                      <Radio className="w-3 h-3" />
                      Stream created
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {/* Optimistic user message */}
          {optimisticUserMsg && (
            <div className="flex justify-end">
              <div className="bg-secondary rounded-2xl rounded-br-sm px-3.5 py-2 max-w-[85%]">
                <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{optimisticUserMsg}</p>
              </div>
            </div>
          )}

          {/* Streaming response */}
          {streaming && streamingText && (
            <div>
              {renderMarkdown(cleanContent(streamingText))}
            </div>
          )}

          {streaming && !streamingText && (
            <div className="flex items-center gap-2 text-muted-foreground text-xs py-1">
              <div className="flex gap-1">
                <div className="w-1.5 h-1.5 rounded-full bg-foreground/40 animate-pulse" style={{ animationDelay: "0ms" }} />
                <div className="w-1.5 h-1.5 rounded-full bg-foreground/40 animate-pulse" style={{ animationDelay: "150ms" }} />
                <div className="w-1.5 h-1.5 rounded-full bg-foreground/40 animate-pulse" style={{ animationDelay: "300ms" }} />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input area */}
      <div className="px-4 py-3 shrink-0">
        <div className="relative">
          {/* Mentions dropdown */}
          {showMentions && filteredStreams.length > 0 && (
            <div className="absolute bottom-full mb-1 left-0 w-56 bg-popover border border-border rounded-lg shadow-lg overflow-hidden z-10">
              {filteredStreams.map((stream, i) => (
                <button
                  key={stream.id}
                  onClick={() => insertMention(stream)}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs transition-colors text-left ${
                    i === mentionIndex ? "bg-accent text-foreground" : "hover:bg-accent"
                  }`}
                >
                  <AtSign className="w-3 h-3 text-muted-foreground" />
                  <span className="truncate">{stream.name}</span>
                  <span className="text-[10px] text-muted-foreground ml-auto">
                    {stream.isFolder ? "folder" : "stream"}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2 bg-secondary rounded-xl px-3 py-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (showMentions && filteredStreams.length > 0) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setMentionIndex((prev) => (prev + 1) % filteredStreams.length);
                    return;
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setMentionIndex((prev) => (prev - 1 + filteredStreams.length) % filteredStreams.length);
                    return;
                  }
                  if (e.key === "Enter") {
                    e.preventDefault();
                    insertMention(filteredStreams[mentionIndex]);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setShowMentions(false);
                    return;
                  }
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Ask anything or create a stream..."
              rows={1}
              className="flex-1 bg-transparent text-foreground placeholder:text-muted-foreground text-[13px] outline-none resize-none leading-relaxed min-h-[24px]"
              style={{ maxHeight: "120px" }}
            />
            <button
              onClick={handleSend}
              disabled={streaming || !input.trim()}
              className="p-1.5 text-muted-foreground hover:text-foreground disabled:opacity-30 transition-all shrink-0 mb-0.5"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>

          {selectedMentions.length > 0 && (
            <div className="flex gap-1 mt-1.5 flex-wrap">
              {selectedMentions.map((id) => {
                const s = streams.find((st) => st.id === id);
                return s ? (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-secondary rounded text-[10px] text-muted-foreground"
                  >
                    @{s.name}
                    <button
                      onClick={() => setSelectedMentions(selectedMentions.filter((m) => m !== id))}
                      className="hover:text-foreground"
                    >
                      &times;
                    </button>
                  </span>
                ) : null;
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
