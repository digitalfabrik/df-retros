import {memo} from 'react'

const ParabolLogoSVG = memo(() => {
  return (
    <svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' fill='none' viewBox='0 0 32 32'>
      <g transform='matrix(-1 0 0 1 32 0)'>
        <path
          stroke='#329AE5'
          strokeLinecap='round'
          strokeWidth='3.2'
          d='M25.79 11.15 A11.3 11.3 0 1 1 12.51 6.05'
        />
        <path
          fill='#329AE5'
          stroke='#329AE5'
          strokeLinejoin='round'
          strokeWidth='0.8'
          d='M16.24 4.84 L9.61 2.58 L12.21 10.57 Z'
        />
      </g>
      <path fill='#B2C730' d='M10 23 V16 L14 13 V16 L18 13 V16 L22 13 V23 Z' />
    </svg>
  )
})

export default ParabolLogoSVG
