import { CharacterSelection } from '@/components/jalees/character-selection'
import { hasJurjaniPortrait } from '@/lib/jalees/mentor-portrait.server'
export const metadata = { title: 'مجلسك الأدبي — جليس' }
export default function MajlisPage() { return <CharacterSelection jurjaniPortrait={hasJurjaniPortrait()} /> }
