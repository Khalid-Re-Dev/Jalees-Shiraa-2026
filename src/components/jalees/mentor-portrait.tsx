import Image from 'next/image'

// Decorative educational artwork; the accompanying mentor name identifies the card.
// Preserve the complete head and upper chest, without a circular face crop.
export function MentorPortrait({className=''}:{className?:string}){
  return <Image src="/images/mentors/al-jurjani.webp" width={512} height={640}
    alt="" unoptimized data-mentor-portrait="al-jurjani"
    className={`relative h-full w-auto max-w-full object-contain object-bottom ${className}`} />
}
