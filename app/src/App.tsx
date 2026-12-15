/** Main component binding Fundi's state controller to its page presentation. */

import { FundiPage } from "./layout";
import { useFundiController } from "./workflow";

/** Render the controlled Fundi capture-to-passport page. */
export function App(): JSX.Element {
  const props = useFundiController();
  return <FundiPage {...props} />;
}
