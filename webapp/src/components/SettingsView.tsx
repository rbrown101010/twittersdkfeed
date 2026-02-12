import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { Wifi, WifiOff, BookOpen, ChevronDown, ChevronUp } from "lucide-react";

export function SettingsView() {
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  useEffect(() => {
    api.get<{ connected: boolean }>("/api/x-stream/status")
      .then((data) => setConnected(data.connected))
      .catch(() => {});
  }, []);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      await api.post("/api/x-stream/connect", {});
      setConnected(true);
    } catch (e) {
      console.error("Failed to connect:", e);
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      await api.post("/api/x-stream/disconnect", {});
      setConnected(false);
    } catch (e) {
      console.error("Failed to disconnect:", e);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-6 py-4 shrink-0">
        <h2 className="text-base font-medium">Settings</h2>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-lg space-y-8">
          {/* X API Connection */}
          <section>
            <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
              {connected ? (
                <Wifi className="w-4 h-4 text-emerald-400" />
              ) : (
                <WifiOff className="w-4 h-4 text-muted-foreground" />
              )}
              X Stream Connection
            </h3>
            <p className="text-xs text-muted-foreground mb-3">
              Connect to X API filtered stream to start capturing tweets in real time.
            </p>
            {connected ? (
              <button
                onClick={handleDisconnect}
                className="px-4 py-2 bg-secondary text-foreground rounded-lg text-sm hover:opacity-80 transition-opacity"
              >
                Disconnect
              </button>
            ) : (
              <button
                onClick={handleConnect}
                disabled={connecting}
                className="px-4 py-2 bg-foreground text-background rounded-lg text-sm font-medium disabled:opacity-40 hover:opacity-90 transition-opacity"
              >
                {connecting ? "Connecting..." : "Connect to X Stream"}
              </button>
            )}
          </section>

          {/* Stream Rules Reference */}
          <section>
            <button
              onClick={() => setRulesOpen(!rulesOpen)}
              className="w-full flex items-center justify-between text-sm font-medium py-1 group"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-muted-foreground" />
                Stream Rules Reference
              </span>
              {rulesOpen ? (
                <ChevronUp className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
              ) : (
                <ChevronDown className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
              )}
            </button>

            {rulesOpen && (
              <div className="mt-3 space-y-5 text-xs text-muted-foreground">
                {/* Basic Matching */}
                <div>
                  <h4 className="text-xs font-medium text-foreground mb-2">Basic Matching</h4>
                  <div className="space-y-1.5">
                    <RuleRow code="keyword" desc="Matches tweets containing the word" />
                    <RuleRow code={`"exact phrase"`} desc="Matches the exact phrase (use quotes)" />
                    <RuleRow code="#hashtag" desc="Matches a specific hashtag" />
                    <RuleRow code="@username" desc="Matches tweets mentioning a user" />
                    <RuleRow code="$AAPL" desc="Matches tweets with a cashtag" />
                  </div>
                </div>

                {/* User Operators */}
                <div>
                  <h4 className="text-xs font-medium text-foreground mb-2">User Operators</h4>
                  <div className="space-y-1.5">
                    <RuleRow code="from:username" desc="Tweets posted by a specific user" />
                    <RuleRow code="to:username" desc="Tweets that are replies to a specific user" />
                    <RuleRow code="retweets_of:username" desc="Retweets of a specific user" />
                  </div>
                </div>

                {/* Verified & Author Profile */}
                <div>
                  <h4 className="text-xs font-medium text-foreground mb-2">Verified & Author Profile</h4>
                  <div className="space-y-1.5">
                    <RuleRow code="is:verified" desc="Tweets from verified accounts" />
                    <RuleRow code="bio:keyword" desc="Author bio contains keyword" />
                    <RuleRow code="bio_name:keyword" desc="Author display name contains keyword" />
                    <RuleRow code="bio_location:keyword" desc="Author profile location contains keyword" />
                  </div>
                </div>

                {/* User Metrics (Ranges) */}
                <div>
                  <h4 className="text-xs font-medium text-foreground mb-2">User Metrics (Ranges)</h4>
                  <div className="space-y-1.5">
                    <RuleRow code="followers_count:500" desc="Authors with exactly 500 followers" />
                    <RuleRow code="followers_count:1000..10000" desc="Authors with 1K-10K followers" />
                    <RuleRow code="followers_count:10000.." desc="Authors with 10K+ followers" />
                    <RuleRow code="tweets_count:..1000" desc="Authors with less than 1K tweets" />
                    <RuleRow code="following_count:100..500" desc="Authors following 100-500 accounts" />
                    <RuleRow code="listed_count:10.." desc="Authors on 10+ lists" />
                  </div>
                </div>

                {/* Tweet Type Filters */}
                <div>
                  <h4 className="text-xs font-medium text-foreground mb-2">Tweet Type Filters</h4>
                  <div className="space-y-1.5">
                    <RuleRow code="is:retweet" desc="Only retweets" />
                    <RuleRow code="is:reply" desc="Only replies" />
                    <RuleRow code="is:quote" desc="Only quote tweets" />
                    <RuleRow code="-is:retweet" desc="Exclude retweets (very common)" />
                    <RuleRow code="-is:reply" desc="Exclude replies" />
                  </div>
                </div>

                {/* Media Filters */}
                <div>
                  <h4 className="text-xs font-medium text-foreground mb-2">Media Filters</h4>
                  <div className="space-y-1.5">
                    <RuleRow code="has:media" desc="Tweets with any media" />
                    <RuleRow code="has:images" desc="Tweets with images" />
                    <RuleRow code="has:videos" desc="Tweets with video" />
                    <RuleRow code="has:links" desc="Tweets with URLs" />
                  </div>
                </div>

                {/* URL Content */}
                <div>
                  <h4 className="text-xs font-medium text-foreground mb-2">URL Content</h4>
                  <div className="space-y-1.5">
                    <RuleRow code={`url:"example.com"`} desc="Tweets linking to a specific domain" />
                    <RuleRow code="url_contains:keyword" desc="URL contains keyword" />
                    <RuleRow code="url_title:keyword" desc="Linked page title contains keyword" />
                    <RuleRow code="url_description:keyword" desc="Linked page description contains keyword" />
                  </div>
                </div>

                {/* Location & Language */}
                <div>
                  <h4 className="text-xs font-medium text-foreground mb-2">Location & Language</h4>
                  <div className="space-y-1.5">
                    <RuleRow code="lang:en" desc="Tweets in English (use ISO 639-1 codes)" />
                    <RuleRow code="lang:es" desc="Spanish" />
                    <RuleRow code="lang:fr" desc="French" />
                    <RuleRow code="lang:ja" desc="Japanese" />
                  </div>
                </div>

                {/* Geographic */}
                <div>
                  <h4 className="text-xs font-medium text-foreground mb-2">Geographic</h4>
                  <div className="space-y-1.5">
                    <RuleRow code={`place:"New York"`} desc="Tweets tagged with a place" />
                    <RuleRow code="place_country:US" desc="Tweets from a specific country (ISO code)" />
                    <RuleRow code="has:geo" desc="Tweets with any geo information" />
                    <RuleRow code="point_radius:[lon lat radius]" desc="Tweets near a geographic point" />
                    <RuleRow code="bounding_box:[west south east north]" desc="Tweets within a geographic box" />
                  </div>
                </div>

                {/* Engagement & Content */}
                <div>
                  <h4 className="text-xs font-medium text-foreground mb-2">Engagement & Content</h4>
                  <div className="space-y-1.5">
                    <RuleRow code="has:mentions" desc="Tweets that mention other users" />
                    <RuleRow code="has:hashtags" desc="Tweets with hashtags" />
                    <RuleRow code="has:cashtags" desc="Tweets with cashtags" />
                  </div>
                </div>

                {/* Advanced */}
                <div>
                  <h4 className="text-xs font-medium text-foreground mb-2">Advanced</h4>
                  <div className="space-y-1.5">
                    <RuleRow code="context:*.keyword" desc="Match by Twitter context annotations" />
                    <RuleRow code={`entity:"entity_name"`} desc="Match by recognized entity" />
                    <RuleRow code="conversation_id:123" desc="All tweets in a conversation thread" />
                    <RuleRow code={`source:"Twitter Web App"`} desc="Tweets from a specific client" />
                    <RuleRow code="sample:15" desc="Random 15% sample of matching tweets" />
                    <RuleRow code={`"word1 word2"~N`} desc="Words within N words of each other" />
                  </div>
                </div>

                {/* Boolean Logic */}
                <div>
                  <h4 className="text-xs font-medium text-foreground mb-2">Boolean Logic</h4>
                  <div className="space-y-1.5">
                    <RuleRow code="word1 word2" desc="AND (space = both must match)" />
                    <RuleRow code="word1 OR word2" desc="OR (either matches)" />
                    <RuleRow code="-word" desc="NOT (exclude tweets with this word)" />
                    <RuleRow code="(group1) OR (group2)" desc="Grouping with parentheses" />
                  </div>
                </div>

                {/* Examples */}
                <div>
                  <h4 className="text-xs font-medium text-foreground mb-2">Examples</h4>
                  <div className="space-y-2">
                    <ExampleRow
                      code="vibecodeapp OR @vibecodeapp"
                      desc="Any mention of vibecodeapp"
                    />
                    <ExampleRow
                      code="from:elonmusk -is:retweet lang:en"
                      desc="Elon's original English tweets"
                    />
                    <ExampleRow
                      code="(bitcoin OR ethereum OR crypto) has:links -is:retweet"
                      desc="Crypto tweets with links, no RTs"
                    />
                    <ExampleRow
                      code={`"artificial intelligence" lang:en -is:retweet -is:reply`}
                      desc="AI discussion, originals only"
                    />
                    <ExampleRow
                      code="from:openai OR from:anthropic OR from:google"
                      desc="Tweets from AI companies"
                    />
                    <ExampleRow
                      code="#buildinpublic has:images"
                      desc="Build in public tweets with images"
                    />
                    <ExampleRow
                      code="is:verified AI -is:retweet"
                      desc="Verified accounts talking about AI"
                    />
                    <ExampleRow
                      code="followers_count:10000.. crypto lang:en"
                      desc="Crypto tweets from 10K+ follower accounts"
                    />
                    <ExampleRow
                      code={`bio:"founder" -is:retweet lang:en`}
                      desc="Tweets from founders, English only"
                    />
                  </div>
                </div>

                {/* Note about engagement metrics */}
                <div className="p-3 rounded-lg bg-secondary/50 border border-border">
                  <h4 className="text-xs font-medium text-foreground mb-2">Note</h4>
                  <p className="text-muted-foreground">
                    Engagement metrics like like count, retweet count, and reply count cannot be filtered via stream rules. These are only available after tweets are collected. Use the Agent to analyze engagement metrics on collected tweets.
                  </p>
                </div>

                {/* Rules */}
                <div className="p-3 rounded-lg bg-secondary/50 border border-border">
                  <h4 className="text-xs font-medium text-foreground mb-2">Rules</h4>
                  <ul className="space-y-1 list-disc list-inside text-muted-foreground">
                    <li>Max 512 characters per rule</li>
                    <li>Multiple words with spaces = AND</li>
                    <li>Use OR between alternatives</li>
                    <li>Negate any operator with - prefix</li>
                    <li>Group complex logic with parentheses</li>
                  </ul>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function RuleRow({ code, desc }: { code: string; desc: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <code className="px-1.5 py-0.5 rounded bg-secondary text-foreground text-[11px] font-mono shrink-0">
        {code}
      </code>
      <span>{desc}</span>
    </div>
  );
}

function ExampleRow({ code, desc }: { code: string; desc: string }) {
  return (
    <div className="space-y-0.5">
      <code className="block px-1.5 py-1 rounded bg-secondary text-foreground text-[11px] font-mono break-all">
        {code}
      </code>
      <span className="text-muted-foreground">{desc}</span>
    </div>
  );
}
