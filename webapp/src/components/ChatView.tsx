import { useState, useRef, useEffect } from "react";
import { useTeam } from "@/lib/team-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Send, Trash2, FileText, AtSign } from "lucide-react";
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

export function ChatView() {
  const { activeTeam } = useTeam();
  const queryClient = useQueryClient();
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [showMentions, setShowMentions] = useState(false);
  const [mentionFilter, setMentionFilter] = useState("");
  const [selectedMentions, setSelectedMentions] = useState<string[]>([]);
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
  }, [history, streamingText]);

  const handleInputChange = (value: string) => {
    setInput(value);

    // Check for @ mentions
    const lastAt = value.lastIndexOf("@");
    if (lastAt !== -1) {
      const afterAt = value.slice(lastAt + 1);
      const hasSpace = afterAt.includes(" ");
      if (!hasSpace) {
        setMentionFilter(afterAt.toLowerCase());
        setShowMentions(true);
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

    // Extract mentioned stream IDs from the message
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
              if (data.done) {
                if (data.sessionId) setSessionId(data.sessionId);
              }
            } catch {}
          }
        }
      }
    } catch (e: any) {
      if (e.name !== "AbortError") {
        console.error("Chat error:", e);
      }
    } finally {
      setStreaming(false);
      setStreamingText("");
      setSelectedMentions([]);
      queryClient.invalidateQueries({ queryKey: ["chat-history"] });
      queryClient.invalidateQueries({ queryKey: ["documents"] });
    }
  };

  const handleClear = async () => {
    if (!activeTeam) return;
    await api.delete(`/api/chat/history?teamId=${activeTeam.id}`);
    setSessionId(null);
    queryClient.invalidateQueries({ queryKey: ["chat-history"] });
  };

  const filteredStreams = visibleStreams.filter(
    (s) => s.name.toLowerCase().includes(mentionFilter)
  );

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header */}
      <div className="px-6 py-4 flex items-center justify-between shrink-0">
        <h2 className="text-base font-medium">Chat</h2>
        <button
          onClick={handleClear}
          className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"
          title="Clear history"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-2xl mx-auto space-y-4">
          {history.length === 0 && !streaming && (
            <div className="text-center text-muted-foreground text-sm py-12">
              <p>Ask about your tweets, create reports, or get insights.</p>
              <p className="text-xs mt-2">
                Use @stream-name to focus on specific streams
              </p>
            </div>
          )}

          {history.map((msg) => (
            <div
              key={msg.id}
              className={`${msg.role === "user" ? "flex justify-end" : ""}`}
            >
              <div
                className={`${
                  msg.role === "user"
                    ? "bg-secondary rounded-2xl rounded-br-md px-4 py-2.5 max-w-[80%]"
                    : "max-w-full"
                }`}
              >
                {msg.role === "user" ? (
                  <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <div className="prose prose-invert prose-sm max-w-none text-foreground/90 [&_p]:leading-relaxed [&_li]:leading-relaxed [&_pre]:bg-secondary [&_pre]:rounded-lg [&_code]:text-foreground/80">
                    <ReactMarkdown>
                      {msg.content.replace(/---DOCUMENT_START---[\s\S]*?---DOCUMENT_END---/g, "").trim()}
                    </ReactMarkdown>
                    {/* Show if a document was saved */}
                    {msg.content.includes("---DOCUMENT_START---") && (
                      <div className="flex items-center gap-1.5 mt-2 text-xs text-muted-foreground bg-secondary rounded-md px-2 py-1.5 w-fit">
                        <FileText className="w-3 h-3" />
                        Document saved
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Streaming response */}
          {streaming && streamingText && (
            <div className="prose prose-invert prose-sm max-w-none text-foreground/90 [&_p]:leading-relaxed">
              <ReactMarkdown>{streamingText}</ReactMarkdown>
            </div>
          )}

          {streaming && !streamingText && (
            <div className="flex items-center gap-2 text-muted-foreground text-sm">
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-foreground" />
              Thinking...
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input area */}
      <div className="px-6 py-4 shrink-0">
        <div className="max-w-2xl mx-auto relative">
          {/* Mentions dropdown */}
          {showMentions && filteredStreams.length > 0 && (
            <div className="absolute bottom-full mb-1 left-0 w-64 bg-popover border border-border rounded-lg shadow-lg overflow-hidden z-10">
              {filteredStreams.map((stream) => (
                <button
                  key={stream.id}
                  onClick={() => insertMention(stream)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-accent transition-colors text-left"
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

          <div className="flex gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Ask about your tweets... (@ to mention a stream)"
              rows={1}
              className="flex-1 px-4 py-2.5 bg-secondary text-foreground placeholder:text-muted-foreground rounded-lg text-sm outline-none focus:ring-1 focus:ring-muted-foreground/30 resize-none"
            />
            <button
              onClick={handleSend}
              disabled={streaming || !input.trim()}
              className="p-2.5 bg-foreground text-background rounded-lg disabled:opacity-40 hover:opacity-90 transition-opacity shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>

          {selectedMentions.length > 0 && (
            <div className="flex gap-1 mt-2 flex-wrap">
              {selectedMentions.map((id) => {
                const s = streams.find((st) => st.id === id);
                return s ? (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-secondary rounded text-xs text-muted-foreground"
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
