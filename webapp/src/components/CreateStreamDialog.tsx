import { useState } from "react";
import { useApp } from "@/lib/app-context";
import { useTeam } from "@/lib/team-context";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

interface CreateStreamDialogProps {
  open: boolean;
  onClose: () => void;
}

export function CreateStreamDialog({ open, onClose }: CreateStreamDialogProps) {
  const { activeTeam } = useTeam();
  const { setActiveView, setActiveStreamId } = useApp();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [rule, setRule] = useState("");
  const [isFolder, setIsFolder] = useState(false);
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [mode, setMode] = useState<"manual" | "ai">("manual");

  if (!open) return null;

  const handleGenerate = async () => {
    if (!aiPrompt.trim() || !activeTeam) return;
    setGenerating(true);
    try {
      const result = await api.post<{ rule: string }>("/api/x-stream/generate-rule", {
        description: aiPrompt,
        teamId: activeTeam.id,
      });
      if (result?.rule) {
        setRule(result.rule);
        setMode("manual");
      }
    } catch (e) {
      console.error("Failed to generate rule:", e);
    } finally {
      setGenerating(false);
    }
  };

  const handleCreate = async () => {
    if (!name.trim() || !activeTeam) return;
    setLoading(true);
    try {
      const stream = await api.post<any>("/api/streams", {
        name: name.trim(),
        description: description.trim() || null,
        rule: isFolder ? null : rule.trim() || null,
        isFolder,
        teamId: activeTeam.id,
      });

      // If it has a rule, register it with X API
      if (!isFolder && rule.trim()) {
        try {
          await api.post("/api/x-stream/rules/add", { streamId: stream.id });
        } catch (e) {
          console.error("Failed to register rule with X:", e);
        }
      }

      queryClient.invalidateQueries({ queryKey: ["streams"] });
      setActiveView("streams");
      setActiveStreamId(stream.id);
      handleClose();
    } catch (e) {
      console.error("Failed to create stream:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setName("");
    setRule("");
    setDescription("");
    setIsFolder(false);
    setAiPrompt("");
    setMode("manual");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={handleClose}>
      <div
        className="w-full max-w-md bg-card rounded-xl border border-border p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold mb-4">
          {isFolder ? "Create Folder" : "Create Stream"}
        </h2>

        {/* Type toggle */}
        <div className="flex gap-2 mb-4">
          <button
            onClick={() => setIsFolder(false)}
            className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
              !isFolder ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Stream
          </button>
          <button
            onClick={() => setIsFolder(true)}
            className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
              isFolder ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Folder
          </button>
        </div>

        <div className="space-y-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name"
            className="w-full px-3 py-2 bg-secondary text-foreground placeholder:text-muted-foreground rounded-lg text-sm outline-none focus:ring-1 focus:ring-muted-foreground/30"
          />

          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            className="w-full px-3 py-2 bg-secondary text-foreground placeholder:text-muted-foreground rounded-lg text-sm outline-none focus:ring-1 focus:ring-muted-foreground/30"
          />

          {!isFolder && (
            <>
              {/* Mode toggle for rule creation */}
              <div className="flex gap-2">
                <button
                  onClick={() => setMode("manual")}
                  className={`px-3 py-1 text-xs rounded-md transition-colors ${
                    mode === "manual"
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Write rule
                </button>
                <button
                  onClick={() => setMode("ai")}
                  className={`px-3 py-1 text-xs rounded-md transition-colors ${
                    mode === "ai"
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  AI generate
                </button>
              </div>

              {mode === "manual" ? (
                <textarea
                  value={rule}
                  onChange={(e) => setRule(e.target.value)}
                  placeholder='X API rule syntax (e.g., "vibecode" OR #vibecode -is:retweet)'
                  rows={3}
                  className="w-full px-3 py-2 bg-secondary text-foreground placeholder:text-muted-foreground rounded-lg text-sm outline-none focus:ring-1 focus:ring-muted-foreground/30 resize-none font-mono"
                />
              ) : (
                <div className="space-y-2">
                  <textarea
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Describe what you want to track (e.g., 'tweets about AI coding tools, excluding retweets, in English')"
                    rows={3}
                    className="w-full px-3 py-2 bg-secondary text-foreground placeholder:text-muted-foreground rounded-lg text-sm outline-none focus:ring-1 focus:ring-muted-foreground/30 resize-none"
                  />
                  <button
                    onClick={handleGenerate}
                    disabled={generating || !aiPrompt.trim()}
                    className="px-3 py-1.5 bg-secondary text-foreground rounded-md text-sm disabled:opacity-40 hover:opacity-80 transition-opacity"
                  >
                    {generating ? "Generating..." : "Generate rule"}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 mt-5">
          <button
            onClick={handleClose}
            className="px-4 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={loading || !name.trim()}
            className="px-4 py-2 bg-foreground text-background rounded-lg text-sm font-medium disabled:opacity-40 hover:opacity-90 transition-opacity"
          >
            {loading ? "Creating..." : "Create"}
          </button>
        </div>
      </div>
    </div>
  );
}
