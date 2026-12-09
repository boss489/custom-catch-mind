import { QRCodeSVG } from "qrcode.react";
import React, { useState } from "react";
import './QRCodeComponent.css'; // Import the CSS file

function QRCodeComponent({ roomId}) {
    const [showQRCode, setShowQRCode] = useState(false);

    const QRCodeModal = () => {
        const inviteLink = `${window.location.origin}${process.env.PUBLIC_URL}/#/?roomId=${roomId}`;

        return (
            <div className="qr-code-modal-backdrop">
                <div className="qr-code-modal-content">
                    <button
                        onClick={() => setShowQRCode(false)}
                        className="qr-code-modal-close-btn"
                    >
                        닫기
                    </button>
                    <h3>QR 코드로 방 참가하기</h3>
                    <QRCodeSVG
                        value={inviteLink}
                        size={256}
                        level={'H'}
                    />
                    <p>휴대폰 카메라로 스캔해 방에 참가하세요</p>
                </div>
            </div>
        );
    };

    return (
        <div>
            <button onClick={() => setShowQRCode(true)} className="qr-code-btn colorfulButtons">
                QR 코드
            </button>

            {/* QR 코드 Modal */}
            {showQRCode && <QRCodeModal />}
        </div>
    );
}

export default QRCodeComponent;
