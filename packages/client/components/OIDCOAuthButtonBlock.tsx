import {useLocation, useNavigate} from 'react-router'
import {Key} from '~/ui/icons'
import useAtmosphere from '../hooks/useAtmosphere'
import useMutationProps from '../hooks/useMutationProps'
import {Button} from '../ui/Button/Button'
import {cn} from '../ui/cn'
import OIDCClientManager from '../utils/OIDCClientManager'
import StyledError from './StyledError'
import StyledTip from './StyledTip'

interface Props {
  invitationToken?: string
  isCreate?: boolean
  getOffsetTop?: () => number
}

const OIDCOAuthButtonBlock = (props: Props) => {
  const {invitationToken, isCreate, getOffsetTop} = props
  const {onError, error, submitting, onCompleted, submitMutation} = useMutationProps({
    errorDisplay: 'inline'
  })
  const atmosphere = useAtmosphere()
  const navigate = useNavigate()
  const location = useLocation()
  const {providerName} = window.__ACTION__.oidc
  const label = isCreate ? `Sign up with ${providerName}` : `Sign in with ${providerName}`
  const openOAuth = () => {
    const mutationProps = {onError, onCompleted, submitMutation, submitting}
    OIDCClientManager.openOAuth(
      atmosphere,
      mutationProps,
      navigate,
      location.search,
      invitationToken,
      getOffsetTop
    )
  }
  return (
    <>
      <Button
        variant='raised'
        size='sm'
        onClick={openOAuth}
        disabled={submitting}
        className={cn(
          'mt-4 h-10 w-60 justify-start bg-slate-200 px-4 text-slate-700 text-sm disabled:opacity-100',
          submitting ? 'bg-slate-300 text-slate-600' : 'bg-white text-slate-700'
        )}
      >
        <Key className='mx-4 text-[18px]' />
        <div>{label}</div>
      </Button>
      {error && !submitting && (
        <StyledError className='mt-2 text-[13px]'>{error.message}</StyledError>
      )}
      {submitting && (
        <StyledTip className='mt-2 text-[13px]'>Continue through the login popup</StyledTip>
      )}
    </>
  )
}

export default OIDCOAuthButtonBlock
