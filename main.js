'use strict';
const { Adapter } = require('@iobroker/adapter-core');
const { TabletManager } = require('./lib/manager');

class TabletManagerAdapter extends Adapter {
    constructor(options = {}) {
        super({...options,name:'tablet-manager'});
        this.manager = new TabletManager(this);
        this.on('ready',()=>this.manager.start().catch(()=>this.log.error('Tablet Manager startup failed')));
        this.on('stateChange',(id,state)=>this.manager.stateChange(id,state).catch(()=>this.log.warn('State update failed')));
        this.on('fileChange',(id,fileName,size)=>this.manager.fileChange(id,fileName,size));
        this.on('message',async obj=>{
            if (!obj?.callback || obj.command !== 'testConnections') return;
            try {
                const result = await this.manager.testConnections();
                this.sendTo(obj.from,obj.command,{result},obj.callback);
            } catch {
                this.sendTo(obj.from,obj.command,{error:'Connection test failed'},obj.callback);
            }
        });
        this.on('unload',callback=>{
            this.manager.stop().catch(()=>this.log.warn('Shutdown cleanup failed')).finally(callback);
        });
    }
}
if (module.parent) module.exports = options => new TabletManagerAdapter(options);
else new TabletManagerAdapter();
