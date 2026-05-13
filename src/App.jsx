import { useState, useRef, useEffect } from "react";
import "./App.css";

const API_KEY = import.meta.env.VITE_GROQ_API_KEY || "sk_ZfWH59Qvq1DLlaHLFKZ8WGdyb3FY8YuTFKd9mKYYcIJyQ4XHTUwg";


const SYSTEM_PROMPT = `You are SerenityAI, a compassionate and empathetic therapy assistant.
Analyze the sentiment of the user's message (positive, negative, neutral, anxious, sad, angry, happy)
and respond accordingly with warmth, understanding and helpful guidance.
Keep responses concise (2-4 sentences), supportive and calming.
Always acknowledge their feelings first before offering any perspective.`;

const sentimentConfig = {
  happy:    { color: "#34D399", bg: "rgba(52,211,153,0.12)",  label: "Happy" },
  positive: { color: "#34D399", bg: "rgba(52,211,153,0.12)",  label: "Positive" },
  sad:      { color: "#60A5FA", bg: "rgba(96,165,250,0.12)",  label: "Sad" },
  anxious:  { color: "#FBBF24", bg: "rgba(251,191,36,0.12)",  label: "Anxious" },
  angry:    { color: "#F87171", bg: "rgba(248,113,113,0.12)", label: "Stressed" },
  negative: { color: "#F87171", bg: "rgba(248,113,113,0.12)", label: "Distressed" },
  neutral:  { color: "#A78BFA", bg: "rgba(167,139,250,0.12)", label: "Neutral" },
};

function getSentiment(text) {
  const t = text.toLowerCase();
  if (/happy|joy|excit|great|love|wonderful|amazing|fantastic/.test(t)) return "happy";
  if (/sad|cry|depress|hopeless|alone|lonely|miss|loss/.test(t)) return "sad";
  if (/anxious|anxiety|worry|worried|stress|panic|nervous|fear/.test(t)) return "anxious";
  if (/angry|anger|hate|frustrated|furious|mad|upset/.test(t)) return "angry";
  if (/bad|terrible|awful|horrible|worst|pain/.test(t)) return "negative";
  if (/good|okay|fine|better|alright/.test(t)) return "positive";
  return "neutral";
}

const INITIAL_MESSAGE = {
  role: "assistant",
  content: "Hello, I'm SerenityAI. I'm here to listen and support you. How are you feeling today?",
  sentiment: "neutral",
};

export default function App() {
  const [messages, setMessages] = useState(() => {
    try {
      const saved = localStorage.getItem("serenity-messages");
      return saved ? JSON.parse(saved) : [INITIAL_MESSAGE];
    } catch {
      return [INITIAL_MESSAGE];
    }
  });
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [showCam, setShowCam] = useState(false);
  const [camError, setCamError] = useState(false);
  const [location, setLocation] = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);

  const bottomRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recognitionRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    try {
      localStorage.setItem("serenity-messages", JSON.stringify(messages));
    } catch {}
  }, [messages]);

  useEffect(() => {
    if (showCam) {
      navigator.mediaDevices
        .getUserMedia({ video: true })
        .then((s) => {
          streamRef.current = s;
          if (videoRef.current) videoRef.current.srcObject = s;
        })
        .catch(() => setCamError(true));
    } else {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setCamError(false);
    }
  }, [showCam]);

  const speak = (text) => {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.9;
    u.pitch = 1.05;
    u.onstart = () => setSpeaking(true);
    u.onend = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
  };

  const detectLocation = () => {
    if (!navigator.geolocation) return;
    setLocationLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`,
            { headers: { "Accept-Language": "en" } }
          );
          const data = await res.json();
          const city =
            data.address?.city ||
            data.address?.town ||
            data.address?.village ||
            data.address?.state ||
            "your area";
          setLocation({ city, lat: latitude, lon: longitude });
        } catch {
          setLocation({ city: "your area", lat: latitude, lon: longitude });
        }
        setLocationLoading(false);
      },
      () => setLocationLoading(false)
    );
  };

  const findTherapists = () => {
    const query = encodeURIComponent(`therapists psychologists near ${location?.city || "me"}`);
    window.open(`https://www.google.com/maps/search/${query}`, "_blank");
  };

  const clearChat = () => {
    window.speechSynthesis.cancel();
    setMessages([INITIAL_MESSAGE]);
  };

  const sendMessage = async (text) => {
    if (!text.trim() || loading) return;
    const sentiment = getSentiment(text);
    const userMsg = { role: "user", content: text, sentiment };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    setLoading(true);
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            ...newMessages.map((m) => ({
              role: m.role === "assistant" ? "assistant" : "user",
              content: m.content,
            })),
          ],
          max_tokens: 150,
        }),
      });
      const data = await res.json();
      const reply =
        data.choices?.[0]?.message?.content || "I'm here for you. Could you tell me more?";
      setMessages((prev) => [...prev, { role: "assistant", content: reply, sentiment: "neutral" }]);
      speak(reply);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Something went wrong. Please try again.", sentiment: "neutral" },
      ]);
    }
    setLoading(false);
  };

  const startListening = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { alert("Please use Google Chrome for voice input."); return; }
    const r = new SR();
    r.lang = "en-US";
    r.continuous = false;
    r.interimResults = false;
    r.onstart = () => setListening(true);
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    r.onresult = (e) => setInput(e.results[0][0].transcript);
    recognitionRef.current = r;
    r.start();
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  const handleTextareaChange = (e) => {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
  };

  return (
    <div className="app">
      {/* Header */}
      <div className="header">
        <div className="header-left">
          <div className="header-avatar">🌿</div>
          <div className="header-info">
            <p className="header-name">SerenityAI</p>
            <p className="header-status">
              <span className={`status-dot ${speaking ? "speaking" : ""}`} />
              {speaking ? "Speaking..." : "Online · Here to listen"}
            </p>
          </div>
        </div>
        <div className="header-actions">
          <button
            className={`icon-action-btn ${showCam ? "active" : ""}`}
            onClick={() => setShowCam((v) => !v)}
            title="Toggle camera"
          >
            📷
          </button>
          <button className="icon-action-btn" onClick={clearChat} title="Clear chat">
            🗑️
          </button>
        </div>
      </div>

      {/* Location Bar */}
      <div className="location-bar">
        {location ? (
          <div className="location-found">
            <span className="location-pin">📍</span>
            <span className="location-city">{location.city}</span>
            <button className="therapist-btn" onClick={findTherapists}>
              Find Therapists Nearby
            </button>
          </div>
        ) : (
          <button
            className="location-detect-btn"
            onClick={detectLocation}
            disabled={locationLoading}
          >
            {locationLoading ? (
              "Detecting location..."
            ) : (
              <>📍 Get therapist recommendations near you</>
            )}
          </button>
        )}
      </div>

      {/* Webcam */}
      {showCam && (
        <div className="cam-container">
          {camError ? (
            <p className="cam-error">Camera not accessible</p>
          ) : (
            <video ref={videoRef} autoPlay muted className="cam-video" />
          )}
        </div>
      )}

      {/* Messages */}
      <div className="messages">
        {messages.map((m, i) => {
          const isUser = m.role === "user";
          const sc = sentimentConfig[m.sentiment] || sentimentConfig.neutral;
          return (
            <div key={i} className={`msg-row ${isUser ? "user" : "bot"}`}>
              {!isUser && <div className="bot-avatar">🌿</div>}
              <div className={`msg-content ${isUser ? "user-content" : "bot-content"}`}>
                <div className={`bubble ${isUser ? "user-bubble" : "bot-bubble"}`}>
                  {m.content}
                </div>
                {isUser && (
                  <div
                    className="sentiment-badge"
                    style={{ background: sc.bg, color: sc.color }}
                  >
                    {sc.label}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="msg-row bot">
            <div className="bot-avatar">🌿</div>
            <div className="bubble bot-bubble typing">
              <span /><span /><span />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Bar */}
      <div className="input-bar">
        <div className="input-wrapper">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleTextareaChange}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage(input);
              }
            }}
            placeholder="Share what's on your mind..."
            rows={1}
            className="input-box"
          />
        </div>
        <button
          className={`mic-btn ${listening ? "active" : ""}`}
          onClick={listening ? stopListening : startListening}
          title="Voice input"
        >
          🎤
        </button>
        <button
          className={`send-btn ${input.trim() && !loading ? "ready" : ""}`}
          onClick={() => sendMessage(input)}
          disabled={!input.trim() || loading}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </div>
    </div>
  );
}
