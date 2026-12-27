// The browser and server share these defaults. A provider ID selects a protocol,
// never a destination supplied in a document or a request.
export const providers=[
 {id:'openrouter',label:'OpenRouter',model:'openrouter/free'},
 {id:'openai',label:'OpenAI',model:'gpt-5.4-mini'},
 {id:'gemini',label:'Google Gemini',model:'gemini-3.1-flash-lite'},
 {id:'xai',label:'Grok · xAI',model:'grok-4.7'},
 {id:'anthropic',label:'Claude · Anthropic',model:'claude-haiku-4-5'},
 {id:'compatible',label:'OpenAI-compatible',model:''}
];
