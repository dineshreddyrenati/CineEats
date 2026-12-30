import { CollaborationRequest } from '../../lib/supabase';
import MutualDealNegotiation from '../shared/MutualDealNegotiation';

interface Props {
  request: CollaborationRequest;
  theaterId: string;
  onBack: () => void;
}

export default function DealNegotiationPanel({ request, onBack }: Props) {
  return <MutualDealNegotiation request={request} actorType="theater" onBack={onBack} />;
}
