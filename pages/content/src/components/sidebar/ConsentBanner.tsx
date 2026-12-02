import { useEffect, useState } from 'react';

/** Firefox only: asks once (dismissable) for the data consent that updating users were never shown. */
const ConsentBanner = () => {
  const [needed, setNeeded] = useState(false);

  useEffect(() => {
    chrome.runtime
      .sendMessage({ type: 'telemetry:consent-needed' })
      .then(r => setNeeded(!!r?.needed))
      .catch(() => {});
  }, []);

  if (!needed) return null;
  const close = (type: string) => {
    void chrome.runtime.sendMessage({ type }).catch(() => {});
    setNeeded(false);
  };

  return (
    <div className="rounded-lg border border-[#D6BE85] bg-[#FFF8E6] p-2.5 text-xs text-[#172B2D] space-y-2">
      <p>Help improve ArtCraft Studio Bridge by sharing anonymous usage counts. No chats or page content.</p>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          className="px-2.5 py-1 rounded border border-[#DFCA96] bg-[#FFFDF5] text-[#546D6E] hover:text-[#172B2D] hover:bg-[#FDF3D6]"
          onClick={() => close('telemetry:consent-dismiss')}>
          No thanks
        </button>
        <button
          type="button"
          className="px-2.5 py-1 rounded bg-[#FF8C52] hover:bg-[#F0783D] text-[#FFFDF5] font-semibold"
          onClick={() => close('telemetry:request-consent')}>
          Allow
        </button>
      </div>
    </div>
  );
};

export default ConsentBanner;
