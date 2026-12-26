# Go Time Agent: training foundation

This is an experimental character-transition model written from scratch. It
learns patterns from a text file and generates text locally. It is **not** a
coding assistant or an autonomous agent, and it does not yet understand code,
use GitHub, connect to Cloudflare, or train on Cloudflare. No pretrained model
or external AI service is used.

Requires Node.js 20 or later. From this folder, install the command with
`npm install --global .`, or run `node bin/go-time-agent.js` directly.

```sh
go-time-agent train ./corpus.txt ./model.json
go-time-agent generate ./model.json "function " 200
```

The training command refuses to overwrite an existing model. Train only on data
you have permission to use; training files and models may contain private
information. Do not commit credentials, private training data, or model files.
Training runs on the machine executing the command, not on Cloudflare. This
small model is a starting experiment, not a practical path to a frontier
coding model without substantial future research, data, compute and evaluation.
