# Vision Bridge

\


\<a href="README_EN.md">
&#x20; \<img src="[https://img.shields.io/badge/lang-English-brightgreen.svg](https://img.shields.io/badge/lang-English-brightgreen.svg)" alt="English">
\</a>

\<div align="center">
&#x20; \<a href="[https://googlecloudjapanaihackathon.devpost.com/](https://googlecloudjapanaihackathon.devpost.com/)">
&#x20;   \<img src="[https://img.shields.io/badge/🏆\_Grand_Prize_Winner-Google_Cloud_AI_Hackathon_2024-1A73E8?style=for-the-badge&logo=google&logoColor=white&labelColor=090909](https://img.shields.io/badge/🏆_Grand_Prize_Winner-Google_Cloud_AI_Hackathon_2024-1A73E8?style=for-the-badge\&logo=google\&logoColor=white\&labelColor=090909)" alt="Grand Prize - Google Cloud AI Hackathon 2024"/>
&#x20; \</a>
\</div>

## About Vision Bridge

**Vision Bridge** is an innovative AI-powered assistant application developed for the **Google Cloud AI Hackathon 2024**. It leverages cutting-edge Artificial Intelligence technologies to help visually impaired individuals navigate and interact with their surroundings more independently and confidently.

The application aims to make everyday activities easier and more accessible through real-time environmental awareness, voice-guided navigation, object recognition, and intelligent voice interaction.

### Project Demo



[Explore the Detailed Project Overview](ProjectOverview.md)

---

## Table of Contents

- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Installation and Setup](#installation-and-setup)
- [How to Use](#how-to-use)
- [Contributing](#contributing)
- [License](#license)

---

## Key Features

1. **Real-Time Environmental Awareness**
   Uses AI to analyze the user's surroundings and provides real-time audio feedback to help users understand their environment.

2. **Voice-Guided Navigation**
   Provides destination-based navigation assistance with voice instructions to help users find optimal routes.

3. **Object and Text Recognition**
   Identifies objects and recognizes text in the surroundings, delivering relevant information through audio feedback.

4. **Voice Command Interaction**
   Enables intuitive, hands-free application control through natural voice commands.

---

## Technology Stack

| Category                    | Technologies                                                    |
| --------------------------- | --------------------------------------------------------------- |
| Frontend                    | Next.js, React, TypeScript                                      |
| Backend                     | Node.js, Express                                                |
| AI/ML                       | Google Cloud Vertex AI (Gemini), Speech-to-Text, Text-to-Speech |
| Natural Language Processing | Dialogflow CX (with Generators)                                 |
| Mapping and Navigation      | Google Maps API                                                 |
| Cloud Infrastructure        | Google Cloud Platform, Cloud Run, Cloud Functions               |
| CI/CD                       | Google Cloud Build                                              |

---

## System Architecture

The following diagram illustrates the high-level architecture of Vision Bridge and the interaction between its frontend, backend, AI services, and cloud infrastructure.



\<div align="center">   \<p>     \<img src="[https://img.shields.io/badge/Built_with-Gemini-1A73E8?style=flat-square&logo=google&logoColor=white](https://img.shields.io/badge/Built_with-Gemini-1A73E8?style=flat-square\&logo=google\&logoColor=white)" alt="Built with Gemini"/>     \<img src="[https://img.shields.io/badge/Deployed_on-Google_Cloud-1A73E8?style=flat-square&logo=googlecloud&logoColor=white](https://img.shields.io/badge/Deployed_on-Google_Cloud-1A73E8?style=flat-square\&logo=googlecloud\&logoColor=white)" alt="Deployed on Google Cloud"/>     \<a href="[https://cloudonair.withgoogle.com/events/generative-ai-summit-24-fall](https://cloudonair.withgoogle.com/events/generative-ai-summit-24-fall)">       \<img src="[https://img.shields.io/badge/Featured_at-Generative_AI_Summit_Tokyo\_](https://img.shields.io/badge/Featured_at-Generative_AI_Summit_Tokyo_)'24-1A73E8?style=flat-square&logo=google&logoColor=white" alt="Featured at Generative AI Summit Tokyo '24"/>     \</a>   \</p> \</div>

---

## Installation and Setup

Follow these steps to run Vision Bridge locally.

### 1. Clone the Repository

```bash
git clone https://github.com/yuting0624/VisionBridge.git
```

### 2. Navigate to the Project Directory

```bash
cd VisionBridge
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create your environment configuration file using the provided template:

```bash
cp .env.template .env
```

Add the required API keys and configuration values to your `.env` file.

### 5. Start the Development Server

```bash
npm run dev
```

The application should now be running in your local development environment.

---

## How to Use

1. **Launch the Application:** Start Vision Bridge in your development environment.
2. **Activate Voice Assistance:** Use the voice command "Help" to learn about the available features and commands.
3. **Enable the Camera:** Activate the camera to begin analyzing the surrounding environment.
4. **Explore Your Surroundings:** Receive AI-generated descriptions and audio feedback about nearby objects and text.
5. **Start Navigation:** Use voice commands to specify your destination and initiate voice-guided navigation.

---

## Contributing

Contributions to Vision Bridge are always welcome!

Whether you want to suggest new features, report bugs, improve documentation, or enhance existing functionality, your contributions are appreciated.

To contribute:

1. Fork this repository.
2. Create a new feature branch.
3. Make your changes.
4. Commit and push your changes.
5. Open a Pull Request describing your improvements.

---

## License

This project is licensed under the **MIT License**.

For more information, please refer to the [LICENSE](LICENSE) file.

---

\<div align="center">

**Vision Bridge — Bridging the Gap Between Vision and Independence Through AI.**

Developed as a submission for the Google Cloud AI Hackathon.

*Building a more accessible and inclusive world through Artificial Intelligence.*

\</div>
