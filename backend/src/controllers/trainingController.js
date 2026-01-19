import { supabase } from '../config/supabase.js';

export const createTraining = async (req, res) => {
  try {
    const { title, description, seatLimit } = req.body;
    const trainerId = req.user.id;

    const { data: training, error } = await supabase
      .from('trainings')
      .insert([
        {
          title,
          description,
          seat_limit: parseInt(seatLimit),
          trainer_id: trainerId
        }
      ])
      .select(`
        *,
        trainer:users!trainings_trainer_id_fkey(id, name, email)
      `)
      .single();

    if (error) throw error;

    res.status(201).json({
      message: 'Training created successfully',
      training
    });
  } catch (error) {
    console.error('Create training error:', error);
    res.status(500).json({ message: 'Server error while creating training' });
  }
};

export const getAllTrainings = async (req, res) => {
  try {
    const { data: trainings, error } = await supabase
      .from('trainings')
      .select(`
        *,
        trainer:users!trainings_trainer_id_fkey(id, name, email)
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;

    // Get enrollment counts for each training
    const trainingsWithStats = await Promise.all(
      trainings.map(async (training) => {
        const { count } = await supabase
          .from('enrollments')
          .select('*', { count: 'exact', head: true })
          .eq('training_id', training.id)
          .eq('status', 'ENROLLED');

        return {
          ...training,
          enrolledCount: count || 0,
          availableSeats: training.seat_limit - (count || 0),
          isFull: (count || 0) >= training.seat_limit
        };
      })
    );

    res.json({ trainings: trainingsWithStats });
  } catch (error) {
    console.error('Get trainings error:', error);
    res.status(500).json({ message: 'Server error while fetching trainings' });
  }
};

export const getTrainingById = async (req, res) => {
  try {
    const { id } = req.params;

    const { data: training, error } = await supabase
      .from('trainings')
      .select(`
        *,
        trainer:users!trainings_trainer_id_fkey(id, name, email)
      `)
      .eq('id', id)
      .single();

    if (error) {
      return res.status(404).json({ message: 'Training not found' });
    }

    const { count } = await supabase
      .from('enrollments')
      .select('*', { count: 'exact', head: true })
      .eq('training_id', id)
      .eq('status', 'ENROLLED');

    const trainingWithStats = {
      ...training,
      enrolledCount: count || 0,
      availableSeats: training.seat_limit - (count || 0),
      isFull: (count || 0) >= training.seat_limit
    };

    res.json({ training: trainingWithStats });
  } catch (error) {
    console.error('Get training error:', error);
    res.status(500).json({ message: 'Server error while fetching training' });
  }
};

export const getTrainerTrainings = async (req, res) => {
  try {
    const trainerId = req.user.id;

    const { data: trainings, error } = await supabase
      .from('trainings')
      .select(`
        *,
        enrollments!inner(
          id,
          enrolled_at,
          status,
          employee:users!enrollments_employee_id_fkey(id, name, email)
        )
      `)
      .eq('trainer_id', trainerId)
      .eq('enrollments.status', 'ENROLLED')
      .order('created_at', { ascending: false });

    if (error) throw error;

    // Get stats for each training
    const trainingsWithStats = await Promise.all(
      trainings.map(async (training) => {
        const { count } = await supabase
          .from('enrollments')
          .select('*', { count: 'exact', head: true })
          .eq('training_id', training.id)
          .eq('status', 'ENROLLED');

        return {
          ...training,
          enrolledCount: count || 0,
          availableSeats: training.seat_limit - (count || 0),
          isFull: (count || 0) >= training.seat_limit
        };
      })
    );

    res.json({ trainings: trainingsWithStats });
  } catch (error) {
    console.error('Get trainer trainings error:', error);
    res.status(500).json({ message: 'Server error while fetching trainings' });
  }
};

export const updateTraining = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, seatLimit } = req.body;
    const trainerId = req.user.id;

    // Check if training exists and belongs to trainer
    const { data: existingTraining, error: fetchError } = await supabase
      .from('trainings')
      .select('*, enrollments!inner(id)')
      .eq('id', id)
      .single();

    if (fetchError || !existingTraining) {
      return res.status(404).json({ message: 'Training not found' });
    }

    if (existingTraining.trainer_id !== trainerId) {
      return res.status(403).json({ message: 'Not authorized to update this training' });
    }

    const enrollmentCount = existingTraining.enrollments?.length || 0;

    if (seatLimit && parseInt(seatLimit) < enrollmentCount) {
      return res.status(400).json({ 
        message: `Cannot reduce seat limit below current enrollments (${enrollmentCount})` 
      });
    }

    const updateData = {};
    if (title) updateData.title = title;
    if (description) updateData.description = description;
    if (seatLimit) updateData.seat_limit = parseInt(seatLimit);

    const { data: updatedTraining, error } = await supabase
      .from('trainings')
      .update(updateData)
      .eq('id', id)
      .select(`
        *,
        trainer:users!trainings_trainer_id_fkey(id, name, email)
      `)
      .single();

    if (error) throw error;

    res.json({
      message: 'Training updated successfully',
      training: updatedTraining
    });
  } catch (error) {
    console.error('Update training error:', error);
    res.status(500).json({ message: 'Server error while updating training' });
  }
};

export const deleteTraining = async (req, res) => {
  try {
    const { id } = req.params;
    const trainerId = req.user.id;

    const { data: training, error: fetchError } = await supabase
      .from('trainings')
      .select('trainer_id')
      .eq('id', id)
      .single();

    if (fetchError || !training) {
      return res.status(404).json({ message: 'Training not found' });
    }

    if (training.trainer_id !== trainerId) {
      return res.status(403).json({ message: 'Not authorized to delete this training' });
    }

    const { error } = await supabase
      .from('trainings')
      .delete()
      .eq('id', id);

    if (error) throw error;

    res.json({ message: 'Training deleted successfully' });
  } catch (error) {
    console.error('Delete training error:', error);
    res.status(500).json({ message: 'Server error while deleting training' });
  }
};