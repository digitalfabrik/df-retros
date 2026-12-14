import type * as React from 'react'
import {PALETTE} from '~/styles/paletteV3'
import featureGrouping from '../../../../../static/images/email/icons/feature-grouping@3x.png'
import featureOwners from '../../../../../static/images/email/icons/feature-owners@3x.png'
import featurePrompts from '../../../../../static/images/email/icons/feature-prompts@3x.png'
import featureSummary from '../../../../../static/images/email/icons/feature-summary@3x.png'
import {useIsAuthenticated} from '../../../components/IsAuthenticatedProvider'
import EmailBorderBottom from '../../email/components/SummaryEmail/MeetingSummaryEmail/EmailBorderBottom'
import {emailFontFamily, emailPrimaryButtonStyle, emailTableBase} from '../../email/styles'

const tableStyle = {
  ...emailTableBase,
  width: '100%'
} as React.CSSProperties

const textStyle = {
  color: PALETTE.SLATE_700,
  fontFamily: emailFontFamily
} as React.CSSProperties
const headingStyle = {
  ...textStyle,
  fontSize: 24,
  fontWeight: 600,
  paddingTop: 24
} as React.CSSProperties
const copyStyle = {
  ...textStyle,
  fontSize: 16,
  paddingTop: 4
} as React.CSSProperties
const subHeadingStyle = {
  ...textStyle,
  fontWeight: 600,
  fontSize: 16,
  paddingTop: 24
} as React.CSSProperties

const primaryButtonStyle = {
  ...emailPrimaryButtonStyle,
  width: '320px'
} as React.CSSProperties
const iconSize = 40
const labelWidth = 298
const featureWidth = iconSize + labelWidth
const featureTableStyle = {
  ...tableStyle,
  width: featureWidth
} as React.CSSProperties
const featureIconCellStyle = {
  height: iconSize,
  padding: '6px 0',
  width: iconSize
} as React.CSSProperties
const featureIconStyle = {
  display: 'block',
  height: iconSize,
  width: iconSize
} as React.CSSProperties
const featureCopyCellStyle = {
  fontSize: 16,
  height: iconSize,
  padding: '6px 0 6px 18px',
  textAlign: 'left',
  width: 280
} as React.CSSProperties

const buttonCellStyle = {
  paddingTop: 24
} as React.CSSProperties

const features = [
  {icon: featurePrompts, copy: 'Custom retrospective formats'},
  {icon: featureGrouping, copy: 'Realtime group participation'},
  {icon: featureSummary, copy: 'Detailed meeting summary email'},
  {icon: featureOwners, copy: 'Takeaway tasks with owners'}
]

const makeFeatureRow = (src: string, featureCopy: string, idx: number) => {
  return (
    <tr key={`feature${idx}`}>
      <td style={featureIconCellStyle} width={iconSize}>
        <img crossOrigin='' height={iconSize} src={src} style={featureIconStyle} width={iconSize} />
      </td>
      <td style={featureCopyCellStyle} width={labelWidth}>
        {featureCopy}
      </td>
    </tr>
  )
}

const CreateAccountSection = () => {
  const isLoggedIn = useIsAuthenticated()

  const primaryActionLabel = isLoggedIn ? 'Go to My Dashboard' : 'Create a Free Account'
  const primaryActionLink = isLoggedIn ? '/meetings' : '/create-account?from=demo'
  const copyLineOne = isLoggedIn
    ? 'Head on over to your dashboard'
    : 'In just a few seconds you’ll have access'
  const copyLineTwo = isLoggedIn ? (
    <span>
      to run <b>a real retrospective</b> with your team.
    </span>
  ) : (
    <span>
      to run <b>unlimited retrospectives</b> with your team.
    </span>
  )
  return (
    <>
      <tr>
        <td style={headingStyle} align='center'>
          {'Thanks for playing!'}
        </td>
      </tr>
      <tr>
        <td align='center' style={copyStyle}>
          {copyLineOne}
        </td>
      </tr>
      <tr>
        <td align='center' style={copyStyle}>
          {copyLineTwo}
        </td>
      </tr>
      <tr>
        <td style={buttonCellStyle}>
          <a
            role='button'
            href={primaryActionLink}
            style={primaryButtonStyle}
            title={primaryActionLabel}
          >
            {primaryActionLabel}
          </a>
        </td>
      </tr>
      <tr>
        <td align='center' style={subHeadingStyle}>
          {'The Retrofabrik Difference'}
        </td>
      </tr>
      <tr>
        <td>
          <table style={featureTableStyle} width={featureWidth}>
            <tbody>{features.map(({icon, copy}, idx) => makeFeatureRow(icon, copy, idx))}</tbody>
          </table>
        </td>
      </tr>
      <EmailBorderBottom />
    </>
  )
}

export default CreateAccountSection
