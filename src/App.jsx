import { useState, useRef, useEffect } from 'react';
import { InferenceClient } from '@huggingface/inference';
import OpenAI from 'openai';
import './App.css';

// Helpers for LocalStorage
const loadChats = () => {
  try {
    const data = localStorage.getItem('imagine_ai_chats');
    return data ? JSON.parse(data) : [];
  } catch (e) {
    return [];
  }
};

const saveChats = (chats) => {
  try {
    localStorage.setItem('imagine_ai_chats', JSON.stringify(chats));
  } catch(e) {
    console.error("Local storage may be full");
  }
};

function App() {
  const [chats, setChats] = useState(loadChats);
  const [currentChatId, setCurrentChatId] = useState(chats[0]?.id || null);

  const [chatInput, setChatInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingAction, setLoadingAction] = useState(null); // 'text' or 'image'
  const [error, setError] = useState(null);
  
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const chatEndRef = useRef(null);

  const currentChat = chats.find(c => c.id === currentChatId) || { messages: [] };
  const messages = currentChat.messages;

  // Auto scroll to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGenerating]);

  // Sync chats to local storage whenever it changes
  useEffect(() => {
    saveChats(chats);
  }, [chats]);

  const createNewChat = () => {
    setCurrentChatId(null);
    setChatInput('');
    setError(null);
    if(window.innerWidth < 768) setSidebarOpen(false);
  };

  const deleteChat = (e, id) => {
    e.stopPropagation();
    const updated = chats.filter(c => c.id !== id);
    setChats(updated);
    if (currentChatId === id) {
      setCurrentChatId(updated[0]?.id || null);
    }
  };

  // Common function to push messages to the right chat
  const appendMessage = (chatId, messageObj) => {
    setChats(prevChats => {
      return prevChats.map(c => c.id === chatId ? { ...c, messages: [...c.messages, messageObj] } : c);
    });
  };

  const handleGenerateImage = async () => {
    if (!chatInput.trim()) return;
    
    let targetChatId = currentChatId;
    let newChatsState = [...chats];

    if (!targetChatId) {
      targetChatId = Date.now().toString();
      const newChat = { id: targetChatId, title: chatInput.trim().slice(0, 30) + "..." || "New Visual", messages: [] };
      newChatsState = [newChat, ...chats];
    }
    
    const userMessage = { role: "user", content: chatInput.trim() };
    
    // Update state to render instantly
    setChats(newChatsState.map(c => c.id === targetChatId ? { ...c, messages: [...c.messages, userMessage] } : c));
    setCurrentChatId(targetChatId);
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
        parameters: { num_inference_steps: 4 },
      });
      const imageUrl = URL.createObjectURL(blob);
      
      const assistantMessage = { role: "assistant", type: "image", url: imageUrl };
      appendMessage(targetChatId, assistantMessage);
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
    
    let targetChatId = currentChatId;
    let newChatsState = [...chats];

    if (!targetChatId) {
      targetChatId = Date.now().toString();
      const newChat = { id: targetChatId, title: chatInput.trim().slice(0, 30) + "..." || "New Conversation", messages: [] };
      newChatsState = [newChat, ...chats];
    }
    
    const userMessage = { role: "user", content: chatInput.trim() };
    const chatToUpdate = newChatsState.find(c => c.id === targetChatId);
    const existingMessages = chatToUpdate ? chatToUpdate.messages : [];
    
    const safeHistory = existingMessages
      .filter(m => m.type !== 'image')
      .map(m => ({ role: m.role, content: m.content || "" }));

    setChats(newChatsState.map(c => c.id === targetChatId ? { ...c, messages: [...c.messages, userMessage] } : c));
    setCurrentChatId(targetChatId);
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

      const assistantMessage = { 
        role: "assistant", 
        type: "text",
        content: chatCompletion.choices[0].message.content 
      };
      appendMessage(targetChatId, assistantMessage);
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
    <div className="app-layout">
      {/* Sidebar Overlay for Mobile */}
      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)}></div>}
      
      {/* Sidebar */}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
           <button className="new-chat-btn" onClick={createNewChat}>
             <span className="plus-icon">+</span> New Chat
           </button>
           <button className="close-sidebar-btn" onClick={() => setSidebarOpen(false)}>✕</button>
        </div>
        <div className="chat-history-list">
           {chats.length === 0 && <div className="empty-history">No history found</div>}
           {chats.map(chat => (
             <div 
               key={chat.id} 
               className={`chat-history-item ${chat.id === currentChatId ? 'active' : ''}`}
               onClick={() => { setCurrentChatId(chat.id); if(window.innerWidth < 768) setSidebarOpen(false); }}
             >
                <div className="chat-icon">💬</div>
                <div className="chat-title">{chat.title}</div>
                <button className="delete-btn" onClick={(e) => deleteChat(e, chat.id)}>🗑</button>
             </div>
           ))}
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="main-workspace">
        <header className="mobile-header">
           <button className="menu-btn" onClick={() => setSidebarOpen(true)}>☰</button>
           <h2>Imagine AI</h2>
           <div style={{width: 32}}></div> {/* Spacer for symmetry */}
        </header>

        <div className="chat-container-modern">
          {(!currentChatId && messages.length === 0) ? (
             <div className="welcome-screen">
                <div className="welcome-logo">✨</div>
                <h1>Imagine AI</h1>
                <p>Chat naturally, or ask me to paint a picture.</p>
             </div>
          ) : (
            <section className="chat-scrollarea">
              <div className="chat-content-bounds">
                {messages.map((msg, idx) => (
                  <div key={idx} className={`chat-message ${msg.role}`}>
                    <div className="message-content">
                      {msg.type === 'image' ? (
                        <div className="chat-image-wrapper">
                          <img src={msg.url} alt="Generated visual" className="chat-result-image" onError={(e) => {e.target.style.display='none'; e.target.parentElement.innerHTML += '<p style="color:#6B7280; font-size: 0.9rem;">Image link expired. Please regenerate.</p>'}} />
                        </div>
                      ) : (
                        msg.content
                      )}
                    </div>
                  </div>
                ))}

                {isGenerating && (
                  <div className="chat-message assistant generating">
                    <div className="message-content">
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
                  </div>
                )}

                {error && (
                  <div className="chat-message error">
                    <div className="message-content">
                      <span className="error-icon">⚠️</span> {error}
                    </div>
                  </div>
                )}
                
                <div ref={chatEndRef} style={{height: 1}} />
              </div>
            </section>
          )}
        </div>

        <section className="input-dock">
           <div className="chat-input-area">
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
           </div>
           <div className="footer-disclaimer">AI can make mistakes. Verify important visual and text information.</div>
        </section>
      </main>
    </div>
  );
}

export default App;
