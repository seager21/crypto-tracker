// Manual smoke test for the news API on the backend port.
const http = require('http');

const testNewsAPI = () => {
  const options = {
    hostname: 'localhost',
    port: 4000,
    path: '/api/news?limit=6&language=en&region=global',
    method: 'GET',
  };

  const req = http.request(options, (res) => {
    let data = '';

    res.on('data', (chunk) => {
      data += chunk;
    });

    res.on('end', () => {
      console.log('News API Response:');
      try {
        const parsed = JSON.parse(data);
        const articles = Array.isArray(parsed.results) ? parsed.results : [];
        console.log(`Found ${articles.length} articles (isMock=${Boolean(parsed.isMock)}):`);
        articles.forEach((article, index) => {
          console.log(`${index + 1}. ${article.title}`);
          console.log(`   Source: ${article.source}`);
          console.log(`   URL: ${article.url}`);
          console.log(`   Published: ${article.publishedAt}`);
          console.log(`   Tags: ${(article.tags || []).join(', ')}`);
          console.log('');
        });
      } catch (e) {
        console.log('Raw response:', data);
      }
    });
  });

  req.on('error', (e) => {
    console.error(`Problem with request: ${e.message}`);
  });

  req.end();
};

console.log('Testing News API at http://localhost:4000/api/news ...');
testNewsAPI();
