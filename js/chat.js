document.addEventListener('DOMContentLoaded', () => {
    const chatToggle = document.getElementById('chat-toggle');
    const chatWindow = document.getElementById('chat-window');
    const chatMessages = document.getElementById('chat-messages');
    const chatInput = document.getElementById('chat-input');
    const sendBtn = document.getElementById('chat-send-btn');
    const chatIcon = document.getElementById('chat-icon');
    const expandBtn = document.getElementById('chat-expand-btn');
    const closeBtn = document.getElementById('chat-close-btn');

    if (!chatToggle || !chatWindow || !chatMessages || !chatInput || !sendBtn) return;

    let isChatOpen = false;
    let isExpanded = false;

    const API_URL = (typeof getApiUrl === 'function')
        ? getApiUrl('/chat')
        : 'http://127.0.0.1:8000/chat';

    function setChatOpen(open) {
        isChatOpen = open;
        chatWindow.classList.toggle('active', open);
        chatToggle.classList.toggle('opened', open);
        chatToggle.setAttribute('aria-expanded', String(open));

        if (chatIcon) {
            chatIcon.className = open ? 'fas fa-times' : 'fas fa-comments';
        }

        if (open) {
            setTimeout(() => chatInput.focus(), 120);
        } else if (isExpanded) {
            toggleExpand();
        }
    }

    function toggleExpand() {
        isExpanded = !isExpanded;
        chatWindow.classList.toggle('expanded', isExpanded);
        if (expandBtn) {
            const icon = expandBtn.querySelector('i');
            if (icon) {
                icon.className = isExpanded ? 'fas fa-compress-alt' : 'fas fa-expand-alt';
            }
            expandBtn.setAttribute('aria-label', isExpanded ? 'Collapse chat' : 'Expand chat');
        }
    }

    function addMessage(text, sender) {
        const messageDiv = document.createElement('div');
        messageDiv.classList.add('chat-msg', sender);

        // Safe text rendering preserving line breaks
        const lines = String(text || '').split('\n');
        lines.forEach((line, idx) => {
            if (idx > 0) messageDiv.appendChild(document.createElement('br'));
            messageDiv.appendChild(document.createTextNode(line));
        });

        chatMessages.appendChild(messageDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function showTyping() {
        removeTyping();
        const typingDiv = document.createElement('div');
        typingDiv.id = 'chat-typing-indicator';
        typingDiv.className = 'chat-msg bot chat-typing';
        typingDiv.innerHTML = '<span></span><span></span><span></span>';
        chatMessages.appendChild(typingDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function removeTyping() {
        const existing = document.getElementById('chat-typing-indicator');
        if (existing) existing.remove();
    }

    async function sendMessage() {
        const userText = chatInput.value.trim();
        if (!userText) return;

        addMessage(userText, 'user');
        chatInput.value = '';
        chatInput.disabled = true;
        sendBtn.disabled = true;
        showTyping();

        try {
            const response = await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: userText })
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const data = await response.json();
            removeTyping();
            addMessage(data.response || 'No response received.', 'bot');
        } catch (error) {
            console.error('Chat error:', error);
            removeTyping();
            addMessage('Sorry, I am having trouble reaching the AI backend right now. You can also reach Yeshwanth at yeshwanthdandu2003@gmail.com.', 'bot');
        } finally {
            chatInput.disabled = false;
            sendBtn.disabled = false;
            chatInput.focus();
        }
    }

    chatToggle.addEventListener('click', () => setChatOpen(!isChatOpen));
    if (closeBtn) closeBtn.addEventListener('click', () => setChatOpen(false));
    if (expandBtn) expandBtn.addEventListener('click', toggleExpand);
    sendBtn.addEventListener('click', sendMessage);

    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && isChatOpen) {
            setChatOpen(false);
        }
    });

    document.querySelectorAll('.chat-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
            chatInput.value = chip.textContent.trim();
            sendMessage();
        });
    });
});
