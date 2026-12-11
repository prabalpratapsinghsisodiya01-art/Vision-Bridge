import type { NextApiRequest, NextApiResponse } from 'next';
import { SessionsClient } from '@google-cloud/dialogflow-cx';

const projectId = process.env.VERTEX_AI_PROJECT_ID;
const location = process.env.VERTEX_AI_LOCATION;
const agentId = process.env.VERTEX_AI_AGENT_ID;

// エンドポイントを正しく設定
const endpoint = 'asia-northeast1-dialogflow.googleapis.com';
const sessionClient = new SessionsClient({ apiEndpoint: endpoint });


function matchLocalEnglishCommand(command: string) {
  const text = (command || '').toLowerCase().trim();

  if (/(start|open|turn on)\s+camera|camera\s+on/.test(text)) {
    return { action: 'startCamera', fulfillmentText: 'Starting the camera.', parameters: {} };
  }
  if (/(stop|close|turn off)\s+camera|camera\s+off/.test(text)) {
    return { action: 'stopCamera', fulfillmentText: 'Stopping the camera.', parameters: {} };
  }
  if (/capture|take\s+(a\s+)?(picture|photo)|snap/.test(text)) {
    return { action: 'captureImage', fulfillmentText: 'Capturing image.', parameters: {} };
  }
  if (/start\s+(analysis|analyzing)|analyze/.test(text)) {
    return { action: 'startAnalysis', fulfillmentText: 'Starting analysis.', parameters: {} };
  }
  if (/stop\s+(analysis|analyzing)/.test(text)) {
    return { action: 'stopAnalysis', fulfillmentText: 'Stopping analysis.', parameters: {} };
  }
  if (/(switch|toggle)\s+mode|video\s+mode|image\s+mode/.test(text)) {
    return { action: 'toggleMode', fulfillmentText: 'Switching mode.', parameters: {} };
  }
  if (/stop\s+(listening|listen)/.test(text)) {
    return { action: 'stopListening', fulfillmentText: 'Stopped listening.', parameters: {} };
  }
  if (/stop\s+(speaking|talking)|be\s+quiet|quiet|shut\s+up/.test(text)) {
    return { action: 'stopSpeaking', fulfillmentText: 'Stopped speaking.', parameters: {} };
  }

  const navMatch = text.match(/(?:navigate|directions|go|take me)\s+to\s+(.+)/);
  if (navMatch && navMatch[1]) {
    const destination = navMatch[1].trim();
    return {
      action: 'startNavigation',
      fulfillmentText: `Starting navigation to ${destination}.`,
      parameters: { destination },
    };
  }

  return null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'POST') {
    try {
      const { command } = req.body;

      // Use local English command matching when Dialogflow CX is not configured
      if (!projectId || !location || !agentId || !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        const localResult = matchLocalEnglishCommand(command);
        return res.status(200).json(
          localResult ?? {
            action: 'NO_MATCH',
            fulfillmentText: "Sorry, I didn't understand that command.",
            parameters: {},
          }
        );
      }
      const sessionId = Math.random().toString(36).substring(7);
      const sessionPath = sessionClient.projectLocationAgentSessionPath(
        projectId ?? '',
        location ?? '',
        agentId ?? '',
        sessionId
      );

      const request = {
        session: sessionPath,
        queryInput: {
          text: {
            text: command,
          },
          languageCode: 'en',
        },
      };

      const [response] = await sessionClient.detectIntent(request);
      const result = response.queryResult;
      if (result) {

        let dialogflowResponse;

        if (result.match && result.match.intent) {

        } else {

          if (result.responseMessages && result.responseMessages.length > 0) {
            for (const message of result.responseMessages) {
              if (message.text && message.text.text && message.text.text.length > 0) {
                const generatedResponse = message.text.text[0];
                try {
                  // JSON文字列から実際のJSONオブジェクトを抽出
                  const jsonMatch = generatedResponse.match(/```json\n([\s\S]*?)\n```/);
                  if (jsonMatch && jsonMatch[1]) {
                    dialogflowResponse = JSON.parse(jsonMatch[1]);
                  } else {
                    throw new Error('JSON not found in the response');
                  }
                } catch (error) {
                  console.error('Error parsing generator response:', error);
                  dialogflowResponse = {
                    action: 'NO_MATCH',
                    fulfillmentText: "Sorry, I couldn't understand that.",
                    parameters: {}
                  };
                }
                break;
              }
            }
          }
        }

        if (!dialogflowResponse) {
          dialogflowResponse = {
            action: 'NO_MATCH',
            fulfillmentText: 'Could not generate a response.',
            parameters: {}
          };
        }

        console.log('Sending response:', JSON.stringify(dialogflowResponse, null, 2));
        res.status(200).json(dialogflowResponse);
      } else {
        console.log('No query result.');
        res.status(200).json({
          action: 'ERROR',
          fulfillmentText: 'Could not get a response.',
          parameters: {}
        });
      }
    } catch (error: any) {
      console.error('Error in processCommand:', error);
      res.status(500).json({ error: 'Error processing command', details: error.message });
    }
  } else {
    res.setHeader('Allow', ['POST']);
    res.status(405).end(`Method ${req.method} Not Allowed`);
  }
}