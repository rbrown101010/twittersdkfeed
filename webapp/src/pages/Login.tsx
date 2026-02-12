import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { authClient } from "@/lib/auth-client";

export default function Login() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const result = await authClient.emailOtp.sendVerificationOtp({
      email: email.trim(),
      type: "sign-in",
    });

    setLoading(false);

    if (result.error) {
      setError(result.error.message || "Failed to send code");
    } else {
      navigate("/verify", { state: { email: email.trim() } });
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold text-foreground tracking-tight">StreamDeck</h1>
          <p className="text-muted-foreground text-sm mt-1">Monitor X in real time</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              required
              className="w-full px-3 py-2.5 bg-secondary text-foreground placeholder:text-muted-foreground rounded-lg text-sm outline-none focus:ring-1 focus:ring-muted-foreground/30 transition-all"
            />
          </div>

          {error ? <p className="text-sm text-red-400">{error}</p> : null}

          <button
            type="submit"
            disabled={loading || !email}
            className="w-full py-2.5 bg-foreground text-background rounded-lg text-sm font-medium disabled:opacity-40 hover:opacity-90 transition-opacity"
          >
            {loading ? "Sending code..." : "Continue with email"}
          </button>
        </form>
      </div>
    </div>
  );
}
