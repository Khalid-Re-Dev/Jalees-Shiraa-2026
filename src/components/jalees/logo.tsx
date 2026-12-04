import Image from 'next/image'
import Link from 'next/link'
import styles from './logo.module.css'

export function Logo() {
  return (
    <Link
      href="/"
      aria-label="جليس، الصفحة الرئيسية"
      className="inline-flex shrink-0 items-center"
    >
      <Image src="/brand/jalees-logo-teal.svg" width={112} height={44} alt="" unoptimized className={styles.light} />
      <Image src="/brand/jalees-logo-orange.svg" width={112} height={44} alt="" unoptimized className={styles.dark} />
    </Link>
  )
}
