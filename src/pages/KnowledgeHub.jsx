import { BookOpen, Package, ShieldCheck, Brain } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import TabsHub from '../components/UI/TabsHub';
import References from './References';
import RawMaterials from './RawMaterials';
import KnowledgeAdmin from './KnowledgeAdmin';
import MaterialMemory from './MaterialMemory';

/* References, E-Numbers, managing references and material memory in one place (the last two for administrators). */
export default function KnowledgeHub() {
  const { isAdmin } = useAuth();
  const admin = isAdmin();
  return <TabsHub ariaLabel="Knowledge" tabs={[
    { key: 'references', label: 'References', icon: BookOpen, Page: References },
    { key: 'e-numbers', label: 'E-Numbers', icon: Package, Page: RawMaterials },
    { key: 'manage', label: 'Manage References', icon: ShieldCheck, show: admin, Page: KnowledgeAdmin },
    { key: 'memory', label: 'Material Memory', icon: Brain, show: admin, Page: MaterialMemory },
  ]} />;
}
