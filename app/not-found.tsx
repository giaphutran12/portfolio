import { Link } from '@/components/ui/link'
import { MessagePage } from '@/components/ui/message-page'

export default function NotFound() {
  return (
    <MessagePage
      heading="Nothing here."
      text="This page does not exist, or I moved it. The home page has everything."
    >
      <Link href="/">Go to the home page</Link>
    </MessagePage>
  )
}
