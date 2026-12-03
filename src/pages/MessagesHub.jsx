import { MessageSquare, Bot } from 'lucide-react';
import TabsHub from '../components/UI/TabsHub';
import Inbox from './Inbox';
import Chat from './Chat';

/* Messages with people, and the AI assistant, in one place. */
export default function MessagesHub() {
  return <TabsHub ariaLabel="Messages" tabs={[
    { key: 'messages', label: 'Messages', icon: MessageSquare, Page: Inbox },
    { key: 'assistant', label: 'AI Assistant', icon: Bot, Page: Chat },
  ]} />;
}
