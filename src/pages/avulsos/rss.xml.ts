import { feed } from '../../og/feed';
export const GET = ({ site }: { site: URL }) => feed(site, 'analises');
