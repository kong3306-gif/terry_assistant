#!/bin/sh
export PM2_HOME=/volume1/Terry_assistant/.pm2
cd /volume1/Terry_assistant
/volume1/Terry_assistant/node_modules/pm2/bin/pm2 resurrect
