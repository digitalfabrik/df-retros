import {ContactInfo} from '../../../../types/constEnums'
import {emailCopyStyle, emailTableBase, emailTextColor} from '../../styles'
import EmptySpace from '../EmptySpace/EmptySpace'

const copyStyle = {
  ...emailCopyStyle,
  color: emailTextColor,
  fontSize: '13px',
  lineHeight: '20px',
  margin: 0,
  textAlign: 'left'
} as const

const linkStyle = {
  ...copyStyle,
  textDecoration: 'underline'
} as const

const year = new Date().getFullYear()

const finePrintStyle = {
  fontSize: 12,
  lineHeight: '1.5',
  margin: '16px auto 0'
}

const EmailFooter = () => {
  return (
    <table align='left' width='100%' style={emailTableBase}>
      <tbody>
        <tr>
          <td>
            <EmptySpace height={8} />
            <div style={finePrintStyle}>
              {'Tür an Tür – Digitalfabrik gGmbH'}
              <br />
              {'Wertachstraße 29'}
              <br />
              {'86153 Augsburg'}
              <br />
              {'Germany'}
              <br />
              <a href={`mailto:${ContactInfo.EMAIL}`} title={ContactInfo.EMAIL} style={linkStyle}>
                {ContactInfo.EMAIL}
              </a>
              <br />
              {`©${year} Tür an Tür – Digitalfabrik gGmbH`}
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  )
}

export default EmailFooter
