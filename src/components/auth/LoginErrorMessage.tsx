import { useLocale } from "@/i18n/LocaleProvider";
import { loginErrorPresentation, translateLogin } from "@/i18n/login-messages";

export function LoginErrorMessage({ error }: { error: string }) {
  const { locale } = useLocale();
  const { message, details } = loginErrorPresentation(locale, error);
  return (
    <>
      <span>{message}</span>
      {details && (
        <details className="mt-2 break-words text-xs font-normal">
          <summary className="cursor-pointer">
            {translateLogin(locale, "Technical details")}
          </summary>
          <p className="mt-1 whitespace-pre-wrap">{details}</p>
        </details>
      )}
    </>
  );
}
