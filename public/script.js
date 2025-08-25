const recordButton = document.getElementById('recordButton');
const shareButton = document.getElementById('shareButton');
const resultContainerOriginal = document.getElementById('resultContainerOriginal');
const resultContainerGerman = document.getElementById('resultContainerGerman');
const companySelect = document.getElementById('companySelect');

let mediaRecorder;
let audioChunks = [];
let audioBlob;
let isRecording = false;
let transcribedText = '';

shareButton.disabled = true; // Disable share button initially

// Check if the browser supports MediaRecorder
if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    alert('Ihr Browser unterstützt keine Audioaufnahme.');
}

recordButton.addEventListener('click', async () => {
    if (!isRecording) {
        // Start Recording
        isRecording = true;
        recordButton.innerHTML = '<i class="fa-solid fa-microphone red"></i>';
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            
            // Determine the best MIME type
            let mimeType = '';
            if (MediaRecorder.isTypeSupported('audio/mp4')) {
              mimeType = 'audio/mp4';
            } else if (MediaRecorder.isTypeSupported('audio/webm')) {
              mimeType = 'audio/webm';
            } else if (MediaRecorder.isTypeSupported('audio/mpeg')) {
              mimeType = 'audio/mpeg';
            } else {
              mimeType = '';
            }
            console.log('Verwendeter MIME-Typ:', mimeType);

            // Initialize MediaRecorder with the best supported MIME type
            mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
            mediaRecorder.start();

            mediaRecorder.ondataavailable = event => {
                if (event.data.size > 0) {
                    audioChunks.push(event.data);
                }
            };

            mediaRecorder.onstop = () => {
                const mimeType = mediaRecorder.mimeType || 'audio/webm';
                audioBlob = new Blob(audioChunks, { type: mimeType });
                console.log('AudioBlob Größe:', audioBlob.size); // Log size
                audioChunks = []; // Reset audioChunks
                console.log('AudioBlob Größe in Safari:', audioBlob.size);
                // After recording stops, send the audioBlob
                sendAudioBlob();
            };

            // Error handling
            mediaRecorder.onerror = event => {
                console.error('MediaRecorder Fehler:', event.error);
                alert(`Aufnahmefehler: ${event.error.name}`);
                isRecording = false;
                recordButton.innerHTML = '<i class="fa-solid fa-hourglass-start"></i>';
            };
        } catch (err) {
            console.error('Fehler bei der Audioaufnahme:', err);
            alert('Fehler bei der Audioaufnahme.');
            isRecording = false;
            recordButton.innerHTML = '<i class="fa-solid fa-hourglass-start"></i>';
        }
    } else {
        // Stop Recording
        mediaRecorder.stop();
        isRecording = false;
        // Button text will be updated in sendAudioBlob()
    }
});

function getExtension(mimeType) {
    switch (mimeType) {
        case 'audio/webm':
        case 'audio/webm; codecs=opus':
            return 'webm';
        case 'audio/mp4':
            return 'mp4';
        case 'audio/ogg':
        case 'audio/ogg; codecs=opus':
            return 'ogg';
        default:
            return 'bin';
    }
}

// Erstelle eine globale Variable für das JSON-Config-Objekt
let configData;

// Lade das JSON bei DOMContentLoaded
window.addEventListener('DOMContentLoaded', async () => {
    try {
        const response = await fetch('./config.json');
        configData = await response.json();

        const companySelect = document.getElementById('companySelect');

        // Standardoption hinzufügen
        const defaultOption = document.createElement('option');
        defaultOption.value = 'Starkgroup'; // Verbinde mit Starkgroup
        defaultOption.text = 'Choose your Company';
        defaultOption.disabled = true;
        companySelect.appendChild(defaultOption);

        // Füge Unternehmen aus JSON zum Dropdown hinzu
        Object.keys(configData).forEach(companyKey => {
            const option = document.createElement('option');
            option.value = companyKey;
            option.text = configData[companyKey].name;
            companySelect.appendChild(option);
        });

        // Überprüfe, ob eine Firma im LocalStorage gespeichert ist
        const savedCompany = localStorage.getItem('selectedCompany');
        if (savedCompany && configData[savedCompany]) {
            companySelect.value = savedCompany;
            applyCompanyStyles(savedCompany);
        } else {
            defaultOption.selected = true;
        }

        // Event-Listener für Dropdown ändern
        companySelect.addEventListener('change', () => {
            const selectedCompany = companySelect.value;
            localStorage.setItem('selectedCompany', selectedCompany); // Speichere die ausgewählte Firma im LocalStorage
            applyCompanyStyles(selectedCompany);
        });
    } catch (error) {
        console.error('Fehler beim Laden der Konfigurationsdatei:', error);
    }
    if (!isTokenValid()) {
        try {
            await obtainBearerToken();
        } catch (error) {
            console.error('Fehler beim Abrufen des Tokens:', error);
            alert('Token konnte nicht abgerufen werden. Bitte versuchen Sie es später erneut.');
        }
    }
});

// Funktion zur Anwendung der Firmenspezifischen Stile
function applyCompanyStyles(companyKey) {
    const companyConfig = configData[companyKey];

    // Titel des Dokuments auf den Namen der Firma setzen
    document.title = `${companyConfig.name} Audio Translator`;

    // Farben anpassen
    document.body.style.backgroundColor = companyConfig.colorBackground;
    document.body.style.color = companyConfig.mainText;
    document.querySelector('.menu').style.backgroundColor = companyConfig.colorBackground;

    // Logo und Hintergrund ändern
    document.querySelector('#infoButton img').src = companyConfig.logo;
    document.querySelector('.bg').style.backgroundImage = `url(${companyConfig.bg})`;

    // Links und Textfarben in der Menüleiste anpassen
    const menuLinks = document.querySelectorAll('.menu button');
    menuLinks.forEach(link => {
        link.style.color = companyConfig.menuText;
    });

    // Farbe für Links und markierte Elemente
    document.querySelectorAll('a').forEach(a => {
        a.style.color = companyConfig.mainLink;
    });
    document.querySelectorAll('.highlight').forEach(el => {
        el.style.color = companyConfig.colorHighlight;
    });
    // Placeholder im Passwortfeld anpassen
    const apiPasswordInput = document.getElementById('apiPasswordInput');
    apiPasswordInput.placeholder = `Passphrase provided by ${companyConfig.name}`;

        // Custom-Mail-Link aktualisieren
    const customMailLink = document.querySelector('.modal-content a');
    customMailLink.href = companyConfig.customMail;

        // **Hier wird die Farbe des `border-bottom` der `.modal-content` angepasst**
    const modalContent = document.querySelector('.modal-content');
    modalContent.style.borderBottom = `0.6em solid ${companyConfig.colorHighlight}`;
    
    // Ändere die `border-top`-Farbe der `.menu` auf die `colorHighlight` der ausgewählten Firma
    const menu = document.querySelector('.menu');
    menu.style.borderTop = `0.5em solid ${companyConfig.colorHighlight}`;
}


// Function to validate the token
function isTokenValid() {
    const token = localStorage.getItem('bearerToken');
    const tokenExpiration = localStorage.getItem('tokenExpiration');
    return token && tokenExpiration && Date.now() < parseInt(tokenExpiration);
}

// Function to obtain the token via the modal
function obtainBearerToken() {
    return new Promise((resolve, reject) => {
        const modalKey = document.getElementById('modalKey');
        modalKey.style.display = 'block';

        const requestBackendTokenButton = document.getElementById('requestBackendToken');
        const apiPasswordInput = document.getElementById('apiPasswordInput');

        // Event Listener
        requestBackendTokenButton.addEventListener('click', async () => {
            requestBackendTokenButton.disabled = true;
            requestBackendTokenButton.textContent = 'Token wird abgerufen...';

            try {
                const apiPassword = apiPasswordInput.value.trim();
                const { token, expirationInSeconds } = await requestBearerToken(apiPassword);
                const expiresAt = Date.now() + expirationInSeconds * 1000;

                localStorage.setItem('bearerToken', token);
                localStorage.setItem('tokenExpiration', expiresAt.toString());

                modalKey.style.display = 'none';
                resolve();
            } catch (error) {
                console.error('Fehler beim Abrufen des Tokens:', error);
                alert('Falsches Passwort. Bitte versuchen Sie es erneut.');
                requestBackendTokenButton.disabled = false;
                requestBackendTokenButton.textContent = 'Token anfordern';
                reject(error);
            }
        });

        // Optional: Submit password on Enter key press
        apiPasswordInput.addEventListener('keypress', (event) => {
            if (event.key === 'Enter') {
                requestBackendTokenButton.click();
            }
        });
    });
}

// Function to request the token from the backend
async function requestBearerToken(password) {
    const response = await fetch('/api/request-token', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password }),
    });

    if (!response.ok) {
        throw new Error(`Token-Anforderung fehlgeschlagen: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    return data;
}

async function sendAudioBlob() {
    const token = localStorage.getItem('bearerToken');
    if (!token) {
        alert('Kein gültiges Token gefunden.');
        return;
    }

    if (!audioBlob || audioBlob.size === 0) {
        alert('Keine Aufnahme zum Senden gefunden.');
        return;
    }
    console.log('Zu sendender AudioBlob Größe in Safari:', audioBlob.size);

    try {
        // Disable buttons
        recordButton.disabled = true;
        shareButton.disabled = true;
        recordButton.innerHTML = '<i class="fa-solid fa-hourglass-start"></i>';

        console.log('Zu sendender AudioBlob Größe:', audioBlob.size);

        const mimeType = audioBlob.type || 'audio/webm';
        const formData = new FormData();
        formData.append('audio', audioBlob, `aufnahme.${getExtension(mimeType)}`);
        
        // Log FormData entries to verify correct file attachment
        for (let [key, value] of formData.entries()) {
            console.log(key, value);
        }

        const serverResponse = await fetch('/api/process-audio', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
            },
            body: formData,
        });

        if (!serverResponse.ok) {
            throw new Error(`Fehler beim Verarbeiten der Audiodatei: ${serverResponse.status} ${serverResponse.statusText}`);
        }

        const data = await serverResponse.json();
        displayResult(data.text, data.original);

        // Enable buttons
        recordButton.disabled = false;
        shareButton.disabled = false;
        recordButton.innerHTML = '<i class="fa-solid fa-microphone"></i>';

        // Reset audioBlob after successful sending
        audioBlob = null;
    } catch (error) {
        console.error('Fehler beim Senden der Audiodatei:', error);
        alert('Fehler beim Senden der Audiodatei.');
        // Enable buttons even if there is an error
        recordButton.disabled = false;
        shareButton.disabled = false;
        recordButton.innerHTML = '<i class="fa-solid fa-hourglass-start"></i>';
    }
}

// Function to display the result
function displayResult(text, original) {
    resultContainerOriginal.innerHTML = `<h3>This is what you said:</h3><p>${original}</p>`;
    resultContainerGerman.innerHTML = `<h3>Send the German equivalent:</h3><p>${text}</p>`;
    transcribedText = text; // Store the transcribed text for sharing
}

// Share Button Event Listener
shareButton.addEventListener('click', async () => {
    if (navigator.share) {
        try {
            await navigator.share({
                title: 'Transkription',
                text: transcribedText,
            });
            console.log('Erfolgreich geteilt');
        } catch (error) {
            console.error('Fehler beim Teilen:', error);
        }
    } else {
        alert('Teilen ist auf diesem Gerät nicht unterstützt.');
    }
});
