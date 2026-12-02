import { useEffect, useState } from 'react';
import { useAuth } from './store/auth';
import { useChat } from './store/chat';
import { AuthScreen } from './screens/AuthScreen';
import { ChatListScreen } from './screens/ChatListScreen';
import { ChatRoomScreen, registerCallHook } from './screens/ChatRoomScreen';
import { CallsScreen } from './screens/CallsScreen';
import { IncomingCall } from './components/IncomingCall';
import { CallOverlay } from './components/CallOverlay';
import { GroupCallOverlay } from './components/GroupCallOverlay';
import { useCall } from './store/call';

/** Apakah layar sempit (HP)? Ikut berubah saat rotasi atau ukuran jendela berubah. */
function useIsMobile(breakpoint = 780): boolean {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= breakpoint
  );

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint}px)`);
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [breakpoint]);

  return isMobile;
}

export function App() {
  const token = useAuth((s) => s.token);
  const hydrate = useAuth((s) => s.hydrate);
  const loadConversations = useChat((s) => s.loadConversations);
  const bindSocket = useChat((s) => s.bindSocket);
  const resetChat = useChat((s) => s.reset);
  const [activeTab, setActiveTab] = useState<'chats' | 'calls'>('chats');

  const { startCall, startGroupCall, bindSocket: bindCallSocket } = useCall();
  const incoming = useCall((s) => s.incoming);
  const call = useCall((s) => s.call);
  const groupCall = useCall((s) => s.groupCall);

  const isMobile = useIsMobile();

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!token) {
      resetChat();
      return;
    }
    bindSocket();
    bindCallSocket();
    void loadConversations();
  }, [token, bindSocket, loadConversations, resetChat, bindCallSocket]);

  useEffect(() => {
    registerCallHook({ startCall, startGroupCall });
  }, [startCall, startGroupCall]);

  if (!token) return <AuthScreen />;

  return (
    <div className={`app ${isMobile ? 'is-mobile' : ''}`}>
      <ChatListScreen activeTab={activeTab} onChangeTab={setActiveTab} />

      <main className="main-pane">
        {activeTab === 'chats' ? (
          <ChatRoomScreen
            isMobile={isMobile}
            // Di HP, tombol kembali menutup chat dan kembali ke daftar.
            onBack={() => useChat.setState({ activeId: null })}
          />
        ) : (
          <CallsScreen onBack={isMobile ? () => setActiveTab('chats') : undefined} />
        )}
      </main>

      {incoming && <IncomingCall />}
      {call && <CallOverlay />}
      {groupCall && <GroupCallOverlay />}
    </div>
  );
}
