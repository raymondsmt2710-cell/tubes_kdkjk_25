import { useEffect } from 'react';
import { useAuth } from './store/auth';
import { useChat } from './store/chat';
import { AuthScreen } from './screens/AuthScreen';
import { ChatListScreen } from './screens/ChatListScreen';
import { ChatRoomScreen, registerCallHook } from './screens/ChatRoomScreen';
import { CallsScreen } from './screens/CallsScreen';
import { IncomingCall } from './components/IncomingCall';
import { CallOverlay } from './components/CallOverlay';
import { GroupCallOverlay } from './components/GroupCallOverlay';
import { useState } from 'react';
import { useCall } from './store/call';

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
    <div className="app">
      <ChatListScreen activeTab={activeTab} onChangeTab={setActiveTab} />

      <main className="main-pane">
        {activeTab === 'chats' ? <ChatRoomScreen /> : <CallsScreen />}
      </main>

      {incoming && <IncomingCall />}
      {call && <CallOverlay />}
      {groupCall && <GroupCallOverlay />}
    </div>
  );
}
