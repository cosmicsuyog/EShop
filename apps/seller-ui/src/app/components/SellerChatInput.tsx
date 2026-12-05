'use client';

import dynamic from 'next/dynamic';
import { ImageIcon, Send, Smile } from 'lucide-react';
import { type ChangeEvent, type Dispatch, type FormEvent, type SetStateAction, useRef, useState } from 'react';

const Picker = dynamic(() => import('emoji-picker-react'), { ssr: false });

export function SellerChatInput({ onSendMessage, message, setMessage }: { onSendMessage: (event: FormEvent<HTMLFormElement>) => void; message: string; setMessage: Dispatch<SetStateAction<string>> }) {
  const [showEmoji, setShowEmoji] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const handleImageUpload = (_event: ChangeEvent<HTMLInputElement>) => { /* Image attachments remain a documented TODO. */ };
  return <form onSubmit={onSendMessage} className="chat-input"><label className="chat-icon-button" title="Attach image"><ImageIcon size={18} aria-hidden="true" /><span className="sr-only">Attach image</span><input type="file" accept="image/*" onChange={handleImageUpload} hidden /></label><button className="chat-icon-button" type="button" onClick={() => setShowEmoji((open) => !open)} aria-label="Choose emoji"><Smile size={18} aria-hidden="true" /></button>{showEmoji && <div className="chat-emoji-picker"><Picker onEmojiClick={(emojiData) => { setMessage((value) => `${value}${emojiData.emoji}`); inputRef.current?.focus(); }} /></div>}<input ref={inputRef} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Type a message..." aria-label="Message" /><button className="chat-send-button" type="submit" disabled={!message.trim()} aria-label="Send message"><Send size={18} aria-hidden="true" /></button></form>;
}
