/**
 * Election Status Update Middleware
 * Automatically updates election status based on current time
 */

const Election = require('../models/Election');

/**
 * Middleware to update election statuses before API responses
 * This ensures that election statuses are current based on time
 */
const updateElectionStatuses = async (req, res, next) => {
  try {
    const currentTime = new Date();
    
    // Update elections that should be marked as completed
    const completedResult = await Election.updateMany(
      {
        status: 'active',
        endTime: { $lt: currentTime }
      },
      {
        $set: { status: 'completed' }
      }
    );
    
    if (completedResult.modifiedCount > 0) {
      console.log(`Updated ${completedResult.modifiedCount} elections to completed status`);
    }
    
    // Optionally, you could also update draft elections to active if they've started
    // (though this might be something you want to control manually)
    /*
    const activatedResult = await Election.updateMany(
      {
        status: 'draft',
        startTime: { $lte: currentTime },
        endTime: { $gt: currentTime }
      },
      {
        $set: { status: 'active' }
      }
    );
    
    if (activatedResult.modifiedCount > 0) {
      console.log(`Activated ${activatedResult.modifiedCount} elections`);
    }
    */
    
    next();
  } catch (error) {
    console.error('Error updating election statuses:', error);
    // Don't fail the request if status update fails
    next();
  }
};

/**
 * Scheduled task to update election statuses periodically
 * Call this every few minutes to keep statuses current
 */
const scheduleStatusUpdates = () => {
  const updateInterval = 5 * 60 * 1000; // 5 minutes
  
  console.log(`📅 Starting election status updates every ${updateInterval / 60000} minutes`);
  
  const intervalId = setInterval(async () => {
    try {
      const currentTime = new Date();
      
      // Update elections that should be marked as completed
      const completedResult = await Election.updateMany(
        {
          status: 'active',
          endTime: { $lt: currentTime }
        },
        {
          $set: { 
            status: 'completed',
            updatedAt: currentTime
          }
        }
      );
      
      // Update elections that should be marked as active (auto-start)
      const activatedResult = await Election.updateMany(
        {
          status: 'draft',
          startTime: { $lte: currentTime },
          endTime: { $gt: currentTime }
        },
        {
          $set: { 
            status: 'active',
            updatedAt: currentTime
          }
        }
      );
      
      if (completedResult.modifiedCount > 0 || activatedResult.modifiedCount > 0) {
        console.log(`⏰ [${new Date().toLocaleTimeString()}] Election status update:`);
        if (completedResult.modifiedCount > 0) {
          console.log(`   • Completed: ${completedResult.modifiedCount} elections`);
        }
        if (activatedResult.modifiedCount > 0) {
          console.log(`   • Activated: ${activatedResult.modifiedCount} elections`);
        }
      }
      
    } catch (error) {
      console.error(`❌ [${new Date().toLocaleTimeString()}] Error updating election statuses:`, error.message);
    }
  }, updateInterval);
  
  // Return the interval ID so it can be cleared if needed
  return intervalId;
};

module.exports = {
  updateElectionStatuses,
  scheduleStatusUpdates
};
