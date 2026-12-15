/** Main component binding Fundi's state controller to its page presentation. */

import { FundiPage } from "./layout";
import { useFundiController } from "./workflow";
import { VerifyPage } from "./custody/VerifyPage";
import { DisabledNotice } from "./custody/DisabledNotice";
import { CUSTODY_ENABLED } from "./features";
import { useState } from "react";
import type { Language } from "./i18n";

/** Render the controlled Fundi capture-to-passport page. */
export function App(): JSX.Element {
  if (window.location.pathname === "/verify") {
    return CUSTODY_ENABLED ? <VerifyPage /> : <DisabledVerifyPage />;
  }
  return <HomePage />;
}

function HomePage(): JSX.Element {
  const props = useFundiController();
  return <FundiPage {...props} />;
}

function DisabledVerifyPage(): JSX.Element {
  const [language, setLanguage] = useState<Language>("en");
  return <DisabledNotice language={language} onLanguageChange={setLanguage} />;
}
