import { useState, useRef, useEffect } from 'react';
import { InferenceClient } from '@huggingface/inference';
import OpenAI from 'openai';
import './App.css';

function App() {
  const [chatInput, setChatInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingAction, setLoadingAction] = useState(null); // 'text' or 'image'
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState(null);
  
  const chatEndRef = useRef(null);

  // Auto scroll to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGenerating]);

  const handleGenerateImage = async () => {
    if (!chatInput.trim()) return;
    
    // 1. Add user prompt to chat
    const userMessage = { role: "user", content: chatInput.trim() };
    setMessages((prev) => [...prev, userMessage]);
    setChatInput('');
    setIsGenerating(true);
    setLoadingAction('image');
    setError(null);

    try {
      const client = new InferenceClient(import.meta.env.VITE_HF_TOKEN);
      const blob = await client.textToImage({
        provider: "nscale",
        model: "stabilityai/stable-diffusion-xl-base-1.0",
        inputs: userMessage.content,
        parameters: { num_inference_steps: 5 },
      });
      const imageUrl = URL.createObjectURL(blob);
      
      // 2. Add image response from assistant
      const assistantMessage = { role: "assistant", type: "image", url: imageUrl };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      console.error("Error generating image:", err);
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setIsGenerating(false);
      setLoadingAction(null);
    }
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim()) return;
    
    // 1. Add user text
    const userMessage = { role: "user", content: chatInput.trim() };
    
    // To prevent OpenAI errors, filter out image objects from history
    const safeHistory = messages
      .filter(m => m.type !== 'image')
      .map(m => ({ role: m.role, content: m.content || "" }));

    setMessages((prev) => [...prev, userMessage]);
    setChatInput('');
    setIsGenerating(true);
    setLoadingAction('text');
    setError(null);

    try {
      const client = new OpenAI({
        baseURL: "https://router.huggingface.co/v1",
        apiKey: import.meta.env.VITE_HF_TOKEN,
        dangerouslyAllowBrowser: true, 
      });

      const chatCompletion = await client.chat.completions.create({
        model: "meta-llama/Llama-3.1-8B-Instruct:novita",
        messages: [...safeHistory, userMessage],
      });

      // 2. Add text response from assistant
      const assistantMessage = { 
        role: "assistant", 
        type: "text",
        content: chatCompletion.choices[0].message.content 
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      console.error("Error generating text:", err);
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setIsGenerating(false);
      setLoadingAction(null);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="container">
      <div className="glass-card">
        <header className="header">
          <h1>Imagine AI</h1>
          <p>Chat naturally, or ask me to paint a picture.</p>
        </header>

        <div className="chat-container">
          <section className="chat-history">
            {messages.length === 0 ? (
              <div className="empty-state" style={{ margin: 'auto' }}>
                <div className="placeholder-icon">✨</div>
                <p>Hello! Ask me a question or tell me what to draw.</p>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div key={idx} className={`chat-message ${msg.role}`}>
                  {msg.type === 'image' ? (
                    <div className="chat-image-wrapper">
                      <img src={msg.url} alt="Generated visual" className="chat-result-image" />
                    </div>
                  ) : (
                    msg.content
                  )}
                </div>
              ))
            )}

            {isGenerating && (
              <div className="chat-message assistant generating">
                {loadingAction === 'image' ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: '#00FFFF' }}>
                    <div className="sparkle-spinner" style={{ width: '20px', height: '20px', borderWidth: '2px' }}></div>
                    Painting...
                  </div>
                ) : (
                  <div className="loading-dots">
                    <div className="dot"></div>
                    <div className="dot"></div>
                    <div className="dot"></div>
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="chat-message error">
                <span className="error-icon">⚠️</span> {error}
              </div>
            )}
            
            <div ref={chatEndRef} />
          </section>

          <section className="chat-input-area">
            <textarea
              className="text-input"
              placeholder="Ask me anything... (Press Enter to chat, 🎨 to draw)"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
            />
            
            <div className="actions">
              <button 
                className="chat-action-btn secondary-btn"
                onClick={handleGenerateImage}
                disabled={isGenerating || !chatInput.trim()}
                title="Generate Image"
              >
                🎨
              </button>
              <button 
                className="chat-action-btn primary-btn"
                onClick={handleSendMessage}
                disabled={isGenerating || !chatInput.trim()}
                title="Send Text Message"
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="2" x2="11" y2="13"></line>
                  <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                </svg>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default App;
