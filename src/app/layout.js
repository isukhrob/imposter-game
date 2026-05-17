import './globals.css';

export const metadata = {
  title: "Imposter O'yini — So'z O'yini",
  description: "Do'stlar bilan o'ynaladigan Imposter so'z o'yini. Xona yarating, do'stlaringizni taklif qiling va imposter kim ekanligini toping!",
  keywords: "imposter, o'yin, so'z o'yini, multiplayer, real-time",
  openGraph: {
    title: "Imposter O'yini",
    description: "Do'stlar bilan o'ynaladigan Imposter so'z o'yini",
    type: 'website',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="uz">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
        <meta name="theme-color" content="#0a0a12" />
      </head>
      <body>
        <div className="bg-animated"></div>
        <div className="orb orb-1"></div>
        <div className="orb orb-2"></div>
        <div className="orb orb-3"></div>
        {children}
      </body>
    </html>
  );
}
