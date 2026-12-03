import { Settings as SettingsIcon, Bot, ClipboardList } from 'lucide-react';
import TabsHub from '../components/UI/TabsHub';
import Settings from './Settings';
import ChatAgentConfig from './ChatAgentConfig';
import QueryTypes from './QueryTypes';

/* Administrators: general settings, AI settings and Query types in one place. */
export default function SettingsHub() {
  return <TabsHub ariaLabel="Settings" tabs={[
    { key: 'general', label: 'عام ترتیبات', icon: SettingsIcon, Page: Settings },
    { key: 'ai', label: 'AI ترتیبات', icon: Bot, Page: ChatAgentConfig },
    { key: 'query-types', label: 'Query کی اقسام', icon: ClipboardList, Page: QueryTypes },
  ]} />;
}
