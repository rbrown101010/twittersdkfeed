import { useState, useRef } from "react";
import { useTeam } from "@/lib/team-context";
import { useApp } from "@/lib/app-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { FileText, Trash2, ArrowLeft, Clock, Download, Loader2 } from "lucide-react";
import ReactMarkdown from "react-markdown";

interface Document {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export function DocumentsView() {
  const { activeTeam } = useTeam();
  const { activeDocumentId, setActiveDocumentId } = useApp();
  const queryClient = useQueryClient();
  const [exporting, setExporting] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  const { data: documents = [], isLoading } = useQuery<Document[]>({
    queryKey: ["documents", activeTeam?.id],
    queryFn: () => api.get<Document[]>(`/api/documents?teamId=${activeTeam?.id}`),
    enabled: !!activeTeam?.id,
  });

  const activeDoc = documents.find((d) => d.id === activeDocumentId);

  const handleDelete = async (id: string) => {
    await api.delete(`/api/documents/${id}`);
    if (activeDocumentId === id) setActiveDocumentId(null);
    queryClient.invalidateQueries({ queryKey: ["documents"] });
  };

  const handleExportPDF = async () => {
    if (!activeDoc || !contentRef.current) return;
    setExporting(true);

    try {
      const html2pdf = (await import("html2pdf.js")).default;

      // Create a clone for PDF generation with print-friendly styles
      const element = contentRef.current.cloneNode(true) as HTMLElement;
      element.style.background = "#ffffff";
      element.style.color = "#1a1a1a";
      element.style.padding = "40px";

      // Apply light theme styles to all elements
      element.querySelectorAll("*").forEach((el) => {
        const htmlEl = el as HTMLElement;
        htmlEl.style.color = "#1a1a1a";
      });

      element.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach((el) => {
        const htmlEl = el as HTMLElement;
        htmlEl.style.color = "#000000";
      });

      element.querySelectorAll("code").forEach((el) => {
        const htmlEl = el as HTMLElement;
        htmlEl.style.background = "#f3f4f6";
        htmlEl.style.color = "#374151";
      });

      element.querySelectorAll("pre").forEach((el) => {
        const htmlEl = el as HTMLElement;
        htmlEl.style.background = "#f3f4f6";
        htmlEl.style.border = "1px solid #e5e7eb";
      });

      element.querySelectorAll("blockquote").forEach((el) => {
        const htmlEl = el as HTMLElement;
        htmlEl.style.borderLeftColor = "#d1d5db";
        htmlEl.style.color = "#6b7280";
      });

      const opt = {
        margin: [10, 10, 10, 10] as [number, number, number, number],
        filename: `${activeDoc.title.replace(/[^a-zA-Z0-9]/g, "_")}.pdf`,
        image: { type: "jpeg" as const, quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: "mm" as const, format: "a4" as const, orientation: "portrait" as const },
      };

      await html2pdf().set(opt).from(element).save();
    } catch (error) {
      console.error("Failed to export PDF:", error);
    } finally {
      setExporting(false);
    }
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  // Document detail view
  if (activeDoc) {
    return (
      <div className="flex-1 flex flex-col min-h-0 bg-background">
        {/* Header */}
        <div className="px-6 py-4 flex items-center gap-3 shrink-0 border-b border-border">
          <button
            onClick={() => setActiveDocumentId(null)}
            className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold tracking-tight truncate">{activeDoc.title}</h2>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
              <Clock className="w-3 h-3" />
              {formatDate(activeDoc.createdAt)}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportPDF}
              disabled={exporting}
              className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Export PDF
            </button>
            <button
              onClick={() => handleDelete(activeDoc.id)}
              className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Document Content */}
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto py-10 px-8">
            <div ref={contentRef} className="document-prose">
              <ReactMarkdown
                components={{
                  h1: ({ children }) => (
                    <h1 className="text-3xl font-bold tracking-tight mb-6 pb-3 border-b border-border">
                      {children}
                    </h1>
                  ),
                  h2: ({ children }) => (
                    <h2 className="text-2xl font-semibold tracking-tight mt-10 mb-4 text-foreground">
                      {children}
                    </h2>
                  ),
                  h3: ({ children }) => (
                    <h3 className="text-xl font-semibold mt-8 mb-3 text-foreground">
                      {children}
                    </h3>
                  ),
                  h4: ({ children }) => (
                    <h4 className="text-lg font-semibold mt-6 mb-2 text-foreground">
                      {children}
                    </h4>
                  ),
                  p: ({ children }) => (
                    <p className="text-[15px] leading-7 text-foreground/90 mb-4">
                      {children}
                    </p>
                  ),
                  ul: ({ children }) => (
                    <ul className="list-disc pl-6 mb-4 space-y-2 text-[15px] leading-7 text-foreground/90">
                      {children}
                    </ul>
                  ),
                  ol: ({ children }) => (
                    <ol className="list-decimal pl-6 mb-4 space-y-2 text-[15px] leading-7 text-foreground/90">
                      {children}
                    </ol>
                  ),
                  li: ({ children }) => (
                    <li className="pl-1">{children}</li>
                  ),
                  blockquote: ({ children }) => (
                    <blockquote className="border-l-4 border-muted-foreground/30 pl-4 py-1 my-4 italic text-muted-foreground">
                      {children}
                    </blockquote>
                  ),
                  code: ({ className, children }) => {
                    const isInline = !className;
                    if (isInline) {
                      return (
                        <code className="px-1.5 py-0.5 rounded bg-secondary text-[13px] font-mono text-foreground/80">
                          {children}
                        </code>
                      );
                    }
                    return (
                      <code className="text-[13px] font-mono">
                        {children}
                      </code>
                    );
                  },
                  pre: ({ children }) => (
                    <pre className="bg-secondary/80 rounded-lg p-4 overflow-x-auto my-4 border border-border">
                      {children}
                    </pre>
                  ),
                  a: ({ href, children }) => (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:text-blue-300 underline underline-offset-2"
                    >
                      {children}
                    </a>
                  ),
                  hr: () => (
                    <hr className="my-8 border-border" />
                  ),
                  strong: ({ children }) => (
                    <strong className="font-semibold text-foreground">{children}</strong>
                  ),
                  em: ({ children }) => (
                    <em className="italic">{children}</em>
                  ),
                  table: ({ children }) => (
                    <div className="overflow-x-auto my-4">
                      <table className="w-full border-collapse text-sm">
                        {children}
                      </table>
                    </div>
                  ),
                  thead: ({ children }) => (
                    <thead className="bg-secondary/50">{children}</thead>
                  ),
                  th: ({ children }) => (
                    <th className="border border-border px-4 py-2 text-left font-semibold">
                      {children}
                    </th>
                  ),
                  td: ({ children }) => (
                    <td className="border border-border px-4 py-2">{children}</td>
                  ),
                }}
              >
                {activeDoc.content}
              </ReactMarkdown>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Documents list view
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-6 py-4 shrink-0 border-b border-border">
        <h2 className="text-lg font-semibold tracking-tight">Documents</h2>
        <p className="text-sm text-muted-foreground mt-0.5">Reports and analyses generated by the AI</p>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-foreground" />
          </div>
        ) : documents.length === 0 ? (
          <div className="text-center text-muted-foreground py-16">
            <FileText className="w-12 h-12 mx-auto mb-4 opacity-30" />
            <p className="font-medium">No documents yet</p>
            <p className="text-sm mt-1">
              Ask the chat to create reports, analyses, or summaries
            </p>
          </div>
        ) : (
          <div className="max-w-2xl mx-auto space-y-2">
            {documents.map((doc) => (
              <button
                key={doc.id}
                onClick={() => setActiveDocumentId(doc.id)}
                className="w-full flex items-center gap-4 p-4 rounded-xl bg-card border border-border hover:border-muted-foreground/30 hover:bg-card/80 transition-all text-left group"
              >
                <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5 text-muted-foreground" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium truncate">{doc.title}</p>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {formatDate(doc.createdAt)}
                  </p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(doc.id);
                  }}
                  className="p-2 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-secondary transition-all text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
