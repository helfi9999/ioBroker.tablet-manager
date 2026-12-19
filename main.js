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
            if (!obj?.callback || !['testConnections','readTabletSettings','applyTabletSettings'].includes(obj.command)) return;
            try {
                const result = obj.command==='testConnections'?await this.manager.testConnections():
                    await this.manager.tabletSettings(obj.command==='applyTabletSettings');
                this.sendTo(obj.from,obj.command,{result},obj.callback);
            } catch {
                this.sendTo(obj.from,obj.command,{error:'Tablet Manager request failed'},obj.callback);
            }
        });
        this.on('unload',callback=>{
            this.manager.stop().catch(()=>this.log.warn('Shutdown cleanup failed')).finally(callback);
        });
    }
}
if (module.parent) module.exports = options => new TabletManagerAdapter(options);
else new TabletManagerAdapter();
