import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";

interface Team {
  id: string;
  name: string;
  role: string;
  members: { id: string; role: string; user: { id: string; name: string; email: string } }[];
}

interface TeamContextType {
  teams: Team[];
  activeTeam: Team | null;
  setActiveTeam: (team: Team) => void;
  refreshTeams: () => Promise<void>;
  loading: boolean;
}

const TeamContext = createContext<TeamContextType>({
  teams: [],
  activeTeam: null,
  setActiveTeam: () => {},
  refreshTeams: async () => {},
  loading: true,
});

export function useTeam() {
  return useContext(TeamContext);
}

export function TeamProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const [teams, setTeams] = useState<Team[]>([]);
  const [activeTeam, setActiveTeam] = useState<Team | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshTeams = async () => {
    try {
      const data = await api.get<Team[]>("/api/teams");

      // If user has no teams, create a default one
      if (!data || data.length === 0) {
        console.log("No teams found, creating default team...");
        const newTeam = await api.post<Team>("/api/teams", { name: "My Workspace" });
        if (newTeam) {
          setTeams([newTeam]);
          setActiveTeam(newTeam);
          setLoading(false);
          return;
        }
      }

      setTeams(data || []);
      if (data && data.length > 0 && !activeTeam) {
        const saved = localStorage.getItem("activeTeamId");
        const found = saved ? data.find((t: Team) => t.id === saved) : null;
        setActiveTeam(found || data[0]);
      }
    } catch (e) {
      console.error("Failed to fetch teams:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (session?.user) {
      refreshTeams();
    } else {
      setLoading(false);
    }
  }, [session?.user]);

  const handleSetActiveTeam = (team: Team) => {
    setActiveTeam(team);
    localStorage.setItem("activeTeamId", team.id);
  };

  return (
    <TeamContext.Provider
      value={{ teams, activeTeam, setActiveTeam: handleSetActiveTeam, refreshTeams, loading }}
    >
      {children}
    </TeamContext.Provider>
  );
}
