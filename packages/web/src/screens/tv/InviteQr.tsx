import { QRCodeSVG } from 'qrcode.react';

type Props = { title: string; path: string };

/** A QR code with the address of a screen on the same site that the TV has open. */
export function InviteQr({ title, path }: Props) {
  return (
    <QRCodeSVG
      title={title}
      value={window.location.origin + path}
      marginSize={4}
      className="h-auto w-[24cqw]"
    />
  );
}
