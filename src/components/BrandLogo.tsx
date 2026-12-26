import logoUrl from '../shared/Saucy Chow Hound Chef Logo.png'

type BrandLogoProps = {
  size?: 'header' | 'hero'
}

export function BrandLogo({ size = 'hero' }: BrandLogoProps) {
  return (
    <img
      className={size === 'header' ? 'brand-logo brand-logo-header' : 'brand-logo brand-logo-hero'}
      src={logoUrl}
      alt="Chow Hound"
    />
  )
}
