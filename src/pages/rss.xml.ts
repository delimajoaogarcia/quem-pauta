// Feed com todos os textos do site; cada seção também tem o seu (por exemplo, /notas-verbais/rss.xml)
import { feed } from '../og/feed';
export const GET = ({ site }: { site: URL }) => feed(site);
