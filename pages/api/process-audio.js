import jwt from 'jsonwebtoken';
import formidable from 'formidable';
import fs from 'fs';
import ffmpeg from 'fluent-ffmpeg';
const OpenAI = require("openai");
const path = require('path');

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
});

export const config = {
    api: {
        bodyParser: false,
    },
};

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ message: 'Method Not Allowed' });
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'Unauthorized' });
    }

    const token = authHeader.split(' ')[1];

    try {
        jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
        return res.status(401).json({ message: 'Invalid Token' });
    }

    const form = formidable();

    form.parse(req, async (err, fields, files) => {
        if (err) {
            console.error('Fehler beim Parsen des Formulars:', err);
            return res.status(400).json({ message: 'Bad Request' });
        }

        const audioFile = Array.isArray(files.audio) ? files.audio[0] : files.audio;

        if (!audioFile) {
            return res.status(400).json({ message: 'No audio file provided' });
        }

        const saveDirectory = './dl/';
        if (!fs.existsSync(saveDirectory)) {
            fs.mkdirSync(saveDirectory, { recursive: true });
        }

        const fullFilename = path.join(saveDirectory, audioFile.originalFilename);
        fs.renameSync(audioFile.filepath, fullFilename);
        console.log('Audio saved to:', fullFilename);

        const convertedFilePath = path.join(saveDirectory, 'converted_audio.ogg');

        // Convert file to OGG
        ffmpeg(fullFilename)
            .toFormat('ogg')
            .on('error', (err) => {
                console.error('Fehler bei der Konvertierung der Audiodatei:', err);
                return res.status(500).json({ message: 'Error converting audio file' });
            })
            .on('end', async () => {
                console.log('Konvertierung abgeschlossen:', convertedFilePath);

                try {
                    const transcriptionResp = await openai.audio.transcriptions.create({
                        model: "whisper-1",
                        file: fs.createReadStream(convertedFilePath),
                        response_format: "text",
                    });

                    const transcription = transcriptionResp.trim();
                    console.log("Whisper:", transcription);

                    const message = `Das GPT analysiert ein vom Mitarbeiter auf der Baustelle gegebenes Transkript einer Audiobotschaft.

Unabhängig von der Originalsprache des Transkripts wird GPT den Inhalt präzise ins Deutsche übersetzen. Dabei wird darauf geachtet, dass die Sprache klar, fließend und professionell ist, sodass das Ergebnis dem Chef und, falls erforderlich, direkt dem Kunden vorgelegt werden kann.

Das GPT wird alle Fehler in Rechtschreibung, Grammatik und Zeichensetzung bereinigen, um eine einwandfreie und gut lesbare deutsche Version zu erzeugen. Falls das gesprochene Original undeutlich oder kontextuell unklar ist, wird GPT versuchen, den tatsächlichen Sinn anhand des Kontextes zu rekonstruieren und verständlich darzustellen.

GPT gibt einen Text ohne Kommentare oder Erklärungen zurück, nur: Die bereinigte und professionelle deutsche Übersetzung des Transkripts, geeignet für den Kunden. Vermeide zusätzliche Kommentare oder Hinweise.`;

                    const response = await openai.chat.completions.create({
                        model: "gpt-4o-mini",
                        messages: [
                            { role: 'system', content: message },
                            { role: 'user', content: transcription },
                        ],
                    });

                    const improvedText = response.choices[0].message.content.trim();
                    console.log("Improved:", improvedText);
                    res.status(200).json({ text: improvedText, original: transcription });
                } catch (error) {
                    console.error('Fehler bei der Verarbeitung der Audiodatei:', error);
                    res.status(500).json({ message: 'Internal Server Error' });
                }
            })
            .save(convertedFilePath); // Save the converted file
    });
}
