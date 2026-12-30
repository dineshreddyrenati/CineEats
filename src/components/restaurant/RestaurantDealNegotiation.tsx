import { CollaborationRequest } from '../../lib/supabase';
import MutualDealNegotiation from '../shared/MutualDealNegotiation';

interface Props {
  request: CollaborationRequest;
  restaurantId: string;
  onBack: () => void;
}

export default function RestaurantDealNegotiation({ request, onBack }: Props) {
  return <MutualDealNegotiation request={request} actorType="restaurant" onBack={onBack} />;
}
