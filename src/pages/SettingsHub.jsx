import { Settings as SettingsIcon, Bot, ClipboardList, List, Building2 } from 'lucide-react';
import TabsHub from '../components/UI/TabsHub';
import Settings from './Settings';
import ChatAgentConfig from './ChatAgentConfig';
import QueryTypes from './QueryTypes';
import Masters from './Masters';

/* Administrators: all settings in one place. */
const DocumentTypes = () => <Masters kind="document-types" />;
const Cities = () => <Masters kind="cities" />;

export default function SettingsHub() {
  return <TabsHub ariaLabel="Settings" tabs={[
    { key: 'general', label: 'General', icon: SettingsIcon, Page: Settings },
    { key: 'ai', label: 'AI Settings', icon: Bot, Page: ChatAgentConfig },
    { key: 'query-types', label: 'Query Types', icon: ClipboardList, Page: QueryTypes },
    { key: 'document-types', label: 'Document Types', icon: List, Page: DocumentTypes },
    { key: 'cities', label: 'Cities', icon: Building2, Page: Cities },
  ]} />;
}
